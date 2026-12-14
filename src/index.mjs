/**
 * @file dsh-sculta 插件入口
 * @description 把 Sculta 的无头建模引擎接成 DSH 的一等公民：每个会话一组
 *              `mcp__sculta__*` 工具，输出根目录限定在该会话的工作区。
 *
 * 生命周期：
 * - 默认 `isolation=agent`：`agent/created` 时在该 Agent 自己的作用域里挂一个引擎进程，
 *   场景与子 Agent 天然隔离，Agent 释放即回收。
 * - `isolation=host`：整个 Host 共用一个引擎，用于节省进程，代价是场景跨会话共享。
 *
 * 启动失败不否决会话创建：日志给出原因，该会话就没有 sculta 工具——建模是可选能力，
 * 不该让用户打不开工作区。
 */

import { Config } from './config.mjs'
import { createRootGuard } from './sculta/guard.mjs'
import { buildLaunchConfig } from './sculta/launch.mjs'
import { loadMcpBridge, mountInstance } from './sculta/mount.mjs'
import { ensureDirectory, realRoot, resolveRoot } from './workspace.mjs'

/**
 * @typedef {object} PluginContext
 * @property {{ guard(guard: (exec: any) => string | undefined): () => void }} tools - 工具注册表；这里只用到守卫
 * @property {{ get(session: unknown): string, ensure(agent: unknown, signal?: AbortSignal): Promise<string>, readonly defaultDirectory: string }} workingDirectory - 会话目录
 * @property {(setup: () => () => unknown, label?: string) => () => void} effect - 注册随插件卸载的清理
 * @property {(event: string, listener: (...args: any[]) => unknown) => () => void} on - 注册事件监听
 * @property {{ error(message: string): void, warn(message: string): void }} logger - 诊断日志
 * @property {(name: string) => any} isolate - 隔离同名服务的作用域
 */

/**
 * @typedef {object} AgentLike
 * @property {unknown} id - 会话标识
 * @property {{ isolate(name: string): any }} ctx - 该 Agent 自己的作用域
 */

export const name = 'sculta'

export const inject = ['tools', 'workingDirectory']

export { Config }

/**
 * 插件激活。
 *
 * @param {PluginContext} ctx - 插件上下文
 * @param {any} config - 已校验的插件配置
 * @returns {Promise<void>} 首个实例挂载完成后返回
 */
export async function apply(ctx, config) {
  const bridge = await loadMcpBridge()
  /** @type {Map<unknown, { dispose: () => Promise<unknown> }>} 已挂载实例，按 Agent 或插件作用域索引 */
  const mounted = new Map()
  /** @type {Map<unknown, string>} 每个 Index 对应的输出根目录，供路径守卫使用 */
  const roots = new Map()
  /** @type {string | undefined} 全局实例（isolation=host）的输出根目录，供没有登记 Agent 的调用兜底 */
  let hostRoot

  ctx.tools.guard(
    createRootGuard({
      serverName: config.serverName,
      rootOf: agent => roots.get(agent) ?? hostRoot,
    }),
  )

  // 卸载插件时先收实例：Agent 作用域可能比插件活得久，不能只依赖作用域销毁。
  ctx.effect(
    () => () => {
      const all = [...mounted.values()]
      mounted.clear()
      return Promise.allSettled(all.map(instance => instance.dispose()))
    },
    'sculta.instances',
  )

  if (config.isolation === 'host') {
    const root = await ensureDirectory(
      resolveRoot({
        root: config.root,
        cwd: ctx.workingDirectory.defaultDirectory,
        defaultDirectory: ctx.workingDirectory.defaultDirectory,
      }),
    )
    hostRoot = await realRoot(root)
    const instance = await mountInstance({
      scope: ctx,
      bridge,
      config: buildLaunchConfig({ root, serverName: config.serverName, ...engineOptions(config) }),
    })
    mounted.set(ctx, instance)
    roots.set(ctx, hostRoot)
    return
  }

  /**
   * 会话创建时挂载该 Agent 的引擎。
   *
   * @param {object} payload - `agent/created` 载荷
   * @param {AgentLike} payload.agent - 新建的 Agent
   * @param {AbortSignal} [payload.signal] - 创建过程的中断信号
   */
  const onAgentCreated = async ({ agent, signal }) => {
    try {
      // workingDirectory.ensure 会校验目录仍然存在，目录被删时先恢复再给引擎用。
      const cwd = await ctx.workingDirectory.ensure(agent, signal)
      const root = await ensureDirectory(resolveRoot({ root: config.root, cwd }))
      const rootReal = await realRoot(root)
      signal?.throwIfAborted()
      const instance = await mountInstance({
        scope: agent.ctx,
        bridge,
        config: buildLaunchConfig({ root, serverName: config.serverName, ...engineOptions(config) }),
      })
      mounted.set(agent, instance)
      roots.set(agent, rootReal)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      ctx.logger?.error(`sculta: 会话 ${String(agent.id)} 的建模引擎未启动：${reason}`)
    }
  }
  const disposer = ctx.on('agent/created', onAgentCreated)

  // `ctx.on()` 的返回值就是注销函数，Cordis 会在插件卸载时连同它一起回收；这里显式
  // 收敛一次，避免不同 Loader 版本对返回值语义的处理差异导致监听器残留。
  if (typeof disposer === 'function') ctx.effect(() => disposer, 'sculta.agent-listener')

  // Agent 释放后回收根目录记录，避免长期运行积累无用条目。
  ctx.on('agent/disposed', (/** @type {{ agent: AgentLike }} */ { agent }) => {
    roots.delete(agent)
    // 实例本身随 agent.ctx 一起销毁，这里只丢掉强引用，避免长跑 Host 无限增长。
    mounted.delete(agent)
  })
}

/**
 * 抽出传给引擎进程的公共选项。
 *
 * @param {any} config - 插件配置
 * @returns {Record<string, unknown>} 与 `buildLaunchConfig()` 对齐的字段
 */
function engineOptions(config) {
  return {
    nodePath: config.nodePath,
    launchTimeoutMs: config.launchTimeoutMs,
    toolCallTimeoutMs: config.toolCallTimeoutMs,
    log: config.log,
  }
}
