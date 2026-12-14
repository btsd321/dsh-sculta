/**
 * @file 引擎进程启动规格
 * @description 生成交给 `McpClientHost.validate()` 的 stdio 服务器配置。
 *
 * 取舍：
 * - 不用 npx：`sculta-3d` 是本插件依赖，直接指向包内入口，安装后即可离线启动。
 * - 关闭重连：引擎进程崩溃意味着场景丢失，静默重启只会让模型在空场景上继续操作。
 * - `failOnStartupError: true`：激活失败要让调用方拿到异常，而不是留下一组不可用的工具。
 */

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 本包根目录；`bin/` 与 `src/` 都相对它定位。 */
const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** 启动器脚本路径。 */
export const LAUNCHER_ENTRY = join(PACKAGE_ROOT, 'bin', 'sculta-mcp.mjs')

/** 引擎会话日志在输出根目录下的相对位置。 */
export const JOURNAL_RELATIVE = join('.sculta', 'mcp.jsonl')

/**
 * @typedef {object} LaunchConfig
 * @property {'stdio'} transport - 传输方式，固定 stdio
 * @property {string} serverName - MCP 服务器名
 * @property {string} command - 可执行文件
 * @property {string[]} args - 启动器参数
 * @property {Record<string, string>} env - 叠加在清理后环境之上的变量
 * @property {string} cwd - 子进程工作目录
 * @property {number} startupTimeoutMs - 启动预算
 * @property {number} toolCallTimeoutMs - 单次调用超时
 * @property {boolean} failOnStartupError - 启动失败是否抛错
 * @property {{ enabled: boolean }} reconnect - 重连策略
 */

/**
 * 组装 stdio 服务器配置。
 *
 * @param {object} options - 组装输入
 * @param {string} options.root - 已归一化的输出根目录
 * @param {string} options.serverName - MCP 服务器名
 * @param {string} [options.nodePath] - 指定 Node 可执行文件；留空复用当前进程映像
 * @param {string} [options.execPath] - 当前进程映像路径，默认为 `process.execPath`
 * @param {boolean} [options.isElectron] - 当前进程是否为 Electron，默认按 `process.versions.electron` 判断
 * @param {number} [options.launchTimeoutMs] - 启动预算
 * @param {number} [options.toolCallTimeoutMs] - 单次调用超时
 * @param {boolean} [options.log] - 是否写引擎会话日志
 * @returns {LaunchConfig} `McpClientHost.validate()` 接受的原始配置
 */
export function buildLaunchConfig({
  root,
  serverName,
  nodePath = '',
  execPath = process.execPath,
  isElectron = process.versions.electron !== undefined,
  launchTimeoutMs = 30_000,
  toolCallTimeoutMs = 120_000,
  log = false,
}) {
  const logFile = log ? join(root, JOURNAL_RELATIVE) : ''
  const command = nodePath === '' ? execPath : nodePath
  const needsElectronNode = nodePath === '' && isElectron
  return {
    transport: 'stdio',
    serverName,
    command,
    args: [LAUNCHER_ENTRY, '--root', root, ...(logFile === '' ? [] : ['--log', logFile])],
    env: {
      // Electron 的进程映像同时是 Node；显式声明后子进程按 Node 语义运行 ESM 入口。
      ...(needsElectronNode ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
    },
    cwd: root,
    startupTimeoutMs: launchTimeoutMs,
    toolCallTimeoutMs,
    failOnStartupError: true,
    reconnect: { enabled: false },
  }
}
