/**
 * @file 引擎实例挂载
 * @description 通过 DSH 自带的 MCP 桥（`@deepseek-ai/dsh-mcp-client`）把 sculta 引擎挂成
 *              一组原生工具。
 *
 * 为什么用 `McpClientHost` 而不是自己实现 JSON-RPC：官方桥已经处理了工具名稳定化、
 * 图片附件投影、超时、取消与告警；自己重写只会重复它的坑。
 *
 * 隔离：`McpClientHost` 是一个以 `mcpClientHost` 为键的服务，profile 里通常已由
 * `dsh-mcp-manager` 提供同名服务，因此每个实例都在 `ctx.isolate()` 出来的作用域里创建，
 * 避免与全局那一份冲突。
 */

/** 与全局 MCP 管理器共存的隔离键。 */
const SERVICE_ISOLATE = 'mcpClientHost'

/**
 * 动态载入 DSH 的 MCP 桥。
 *
 * 之所以延迟导入：本插件的纯逻辑（路径、参数、配置）要能在没有 DSH 的普通 Node 里被
 * 单测覆盖；把桥的导入放在挂载点，测试就不必伪造整个 Harness。
 *
 * @returns {Promise<Record<string, any>>} `@deepseek-ai/dsh-mcp-client` 的模块命名空间
 * @throws {Error} 桥不可用时给出可执行的说明
 */
export async function loadMcpBridge() {
  try {
    return await import('@deepseek-ai/dsh-mcp-client')
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `sculta: 无法载入 DSH 的 MCP 桥 @deepseek-ai/dsh-mcp-client（${reason}）。` +
        '它随 DSH 提供，请确认 DSH 版本不低于 0.3.0-rc.1。',
    )
  }
}

/**
 * 在一个作用域里挂载引擎实例。
 *
 * @param {object} options - 挂载输入
 * @param {{ isolate(name: string): any }} options.scope - 承载实例的上下文（Agent 作用域或插件作用域）
 * @param {Record<string, unknown>} options.config - `buildLaunchConfig()` 的结果
 * @param {readonly string[]} [options.configPath] - 错误信息里的配置路径
 * @param {Record<string, any>} [options.bridge] - 已载入的桥，缺省时现载
 * @returns {Promise<{ ready: any, dispose: () => Promise<unknown> }>} 已就绪的实例
 * @throws {Error} 参数非法或引擎启动失败时
 */
export async function mountInstance({ scope, config, configPath = ['sculta'], bridge }) {
  const McpClient = bridge ?? (await loadMcpBridge())
  if (typeof McpClient.McpClientHost !== 'function') {
    throw new Error(
      'sculta: 当前 DSH 提供的 MCP 桥没有导出 McpClientHost，插件无法挂载引擎。' +
        '请确认 DSH 版本不低于 0.3.0-rc.1。',
    )
  }
  const owner = scope.isolate(SERVICE_ISOLATE)
  const host = new McpClient.McpClientHost(owner)
  /** @type {{ ready: Promise<unknown>, dispose: () => Promise<unknown> } | undefined} */
  let instance
  try {
    const resolved = host.validate(config, configPath)
    const mounted = host.mount(resolved)
    instance = mounted
    await mounted.ready
  } catch (error) {
    // 启动失败时把已创建的作用域收干净，避免留下一个常驻的 failed 服务。
    await instance?.dispose().catch(() => undefined)
    throw error
  }
  if (instance === undefined) {
    // `mount()` 正常返回后才可能走到这里；留一条显式断言，让返回类型对调用方确定。
    throw new Error('sculta: MCP 桥没有返回实例句柄')
  }
  return instance
}
