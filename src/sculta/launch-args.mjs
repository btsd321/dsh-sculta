/**
 * @file 启动器参数约定
 * @description 定义 `bin/sculta-mcp.mjs` 与宿主侧共用的命令行契约，并保持全部为纯函数，
 *              以便不启动进程就能覆盖参数、根目录与环境的组合。
 *
 * 契约：
 * ```
 * dsh-sculta-mcp --root <dir> [--log <file>] [其他参数原样转发给引擎]
 * ```
 */

import { isAbsolute, resolve } from 'node:path'

/** 启动器接受的选项名。 */
const ROOT_FLAG = '--root'
const LOG_FLAG = '--log'

/** 引擎读取根目录的环境变量（原生版支持；npm/WASM 版 0.4.6 尚未实现，由宿主守卫兜底）。 */
export const ENGINE_ROOT_ENV = 'SCULTA_MCP_ROOT'

/** 引擎写会话日志的环境变量（npm/WASM 版 0.4.6 已支持，优先于 --log 参数）。 */
export const ENGINE_LOG_ENV = 'SCULTA_MCP_LOG'

/**
 * 解析启动器参数。
 *
 * @param {readonly string[]} argv - 不含 node 与脚本路径的参数
 * @returns {{ root: string, log: string, passthrough: string[] }} 解析结果；未出现的项为空串
 */
export function parseArgs(argv) {
  /** @type {{ root: string, log: string, passthrough: string[] }} */
  const parsed = { root: '', log: '', passthrough: [] }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === undefined) continue
    if (arg === ROOT_FLAG) {
      const value = nextValue(argv, index)
      if (value !== undefined) {
        parsed.root = value
        index += 1
      }
      continue
    }
    if (arg === LOG_FLAG) {
      const value = nextValue(argv, index)
      if (value !== undefined) {
        parsed.log = value
        index += 1
      }
      continue
    }
    parsed.passthrough.push(arg)
  }
  return parsed
}

/**
 * 读取选项值，不把下一个选项当成值吞掉。
 *
 * @param {readonly string[]} argv - 参数表
 * @param {number} index - 选项所在下标
 * @returns {string | undefined} 选项值；缺值或下一项仍是选项时返回 undefined
 */
function nextValue(argv, index) {
  const value = argv[index + 1]
  if (value === undefined || value.startsWith('--')) return undefined
  return value
}

/**
 * 把 `--root` 归一化为绝对路径。
 *
 * @param {string} root - 参数原值
 * @param {string} [cwd] - 相对路径的基准目录，默认进程工作目录
 * @returns {string} 绝对路径
 * @throws {Error} 缺失或为空时
 */
export function normalizeRoot(root, cwd = process.cwd()) {
  const value = root.trim()
  if (value === '') {
    throw new Error(`sculta-mcp: 必须提供 ${ROOT_FLAG}，它限定模型文件的读写范围`)
  }
  return isAbsolute(value) ? resolve(value) : resolve(cwd, value)
}

/**
 * 计算传给引擎进程的环境变量。
 *
 * @param {Record<string, string | undefined>} parentEnv - 继承的环境
 * @param {{ root: string, log: string }} options - 归一化后的路径
 * @returns {Record<string, string | undefined>} 叠加了引擎约定的环境
 */
export function engineEnv(parentEnv, { root, log }) {
  return {
    ...parentEnv,
    [ENGINE_ROOT_ENV]: root,
    ...(log === '' ? {} : { [ENGINE_LOG_ENV]: log }),
  }
}

/**
 * 计算传给引擎进程的参数。
 *
 * @param {{ passthrough: readonly string[] }} options - 需要原样转发的参数
 * @returns {string[]} 引擎参数；根目录与日志走环境变量，避免两条来源互相覆盖
 */
export function engineArgs({ passthrough }) {
  return [...passthrough]
}
