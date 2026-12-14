/**
 * @file 输出路径围栏
 * @description 拒绝把模型文件写到会话工作区之外的调用。
 *
 * 背景：sculta 的 CLI 与原生 `sculta-mcp` 支持 `--root` 限界，但 0.4.6 的 npm/WASM 版
 * `sculta-mcp` 只实现了 `--log`，`SCULTA_MCP_ROOT` 不生效。因此限界必须由宿主侧保证：
 * 在工具调用进入引擎之前拦截越界路径。`ctx.tools.guard()` 是同步判定，正好用于这种
 * "无论注册顺序如何都必须成立"的规则。
 */

import { existsSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'

/** 引擎的写文件工具：`eval` 的 `out[]`，`export` 的 `path`/`paths[]`。 */
const WRITING_TOOLS = new Set(['eval', 'export'])

/**
 * 判断目标路径是否仍在根目录内。
 *
 * @param {string} root - 允许的根目录（绝对路径）
 * @param {string} target - 待判定的绝对路径
 * @returns {boolean} 是否在根目录内
 */
export function isInside(root, target) {
  const rel = relative(resolve(root), resolve(target))
  if (rel === '') return true
  if (isAbsolute(rel)) return false
  return !rel.split(sep).includes('..')
}

/**
 * 收集一次调用要写入的路径。
 *
 * @param {string} tool - 去掉 `mcp__<server>__` 前缀后的工具名
 * @param {unknown} args - 调用参数
 * @returns {string[]} 路径字符串；非字符串项被忽略
 */
export function collectWritePaths(tool, args) {
  if (!WRITING_TOOLS.has(tool) || typeof args !== 'object' || args === null) return []
  const record = /** @type {Record<string, unknown>} */ (args)
  /** @type {string[]} */
  const paths = []
  /** @param {unknown} value - 单个候选路径 */
  const push = value => {
    if (typeof value === 'string' && value.trim() !== '') paths.push(value)
  }
  if (Array.isArray(record.out)) record.out.forEach(push)
  if (Array.isArray(record.paths)) record.paths.forEach(push)
  push(record.path)
  return paths
}

/**
 * 判断目标路径经符号链接解析后是否仍在根目录内。
 *
 * 词法判定挡不住 `root/link -> /outside` 这种布局：`link/file` 在字符串上仍在根目录，
 * 实际落点却在根外。因此对目标的最深已存在祖先取真实路径再判定。
 *
 * @param {string} rootReal - 已解析真实路径的根目录
 * @param {string} target - 待判定的绝对路径（允许尚不存在）
 * @param {object} [io] - 测试注入点
 * @param {(path: string) => string} [io.realpath] - 取真实路径
 * @param {(path: string) => boolean} [io.exists] - 判断路径是否存在
 * @returns {boolean} 是否仍在根目录内
 */
export function isInsideReal(rootReal, target, io = {}) {
  const realpath = io.realpath ?? realpathSync
  const exists = io.exists ?? existsSync
  if (!isInside(rootReal, target)) return false
  const ancestor = deepestExistingAncestor(target, exists)
  if (ancestor === undefined) return false
  try {
    return isInside(rootReal, realpath(ancestor))
  } catch {
    // 真实路径不可读时按拒绝处理：围栏宁可过严，也不能放过越界写入。
    return false
  }
}

/**
 * 找到目标路径上最深的已存在祖先目录。
 *
 * @param {string} target - 绝对路径
 * @param {(path: string) => boolean} exists - 存在性判断
 * @returns {string | undefined} 已存在的最近祖先；一个都不存在时返回 undefined
 */
export function deepestExistingAncestor(target, exists) {
  let current = target
  while (true) {
    if (exists(current)) return current
    const parent = dirname(current)
    if (parent === current) return undefined
    current = parent
  }
}

/**
 * 构造工具守卫。
 *
 * @param {object} options - 守卫输入
 * @param {string} options.serverName - MCP 服务器名，决定工具前缀
 * @param {(agent: unknown) => string | undefined} options.rootOf - 按 Agent 取输出根目录真实路径
 * @param {object} [options.io] - 透传给 {@link isInsideReal} 的测试注入点
 * @returns {(exec: any) => string | undefined} 守卫；越界时返回中文拒绝原因
 */
export function createRootGuard({ serverName, rootOf, io }) {
  const prefix = `mcp__${serverName}__`
  return exec => {
    if (typeof exec?.name !== 'string' || !exec.name.startsWith(prefix)) return undefined
    const root = rootOf(exec.agent)
    // 根目录未知时按拒绝处理：0.4.6 的引擎不认 --root，守卫是唯一的边界，
    // 不能因为一次查找失败就放行写入。
    if (root === undefined) {
      return `sculta: 当前会话没有登记输出根目录，拒绝执行 ${exec.name}。` +
        '请重新打开会话；若持续出现请反馈。'
    }
    const tool = exec.name.slice(prefix.length)
    for (const target of collectWritePaths(tool, exec.arguments)) {
      const absolute = resolve(root, target)
      if (!isInsideReal(root, absolute, io)) {
        return (
          `sculta: 写入路径 "${target}" 超出了本会话的输出根目录 ${root}。` +
          '请改用相对路径，或把文件放到工作区内。'
        )
      }
    }
    return undefined
  }
}
