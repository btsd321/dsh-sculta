/**
 * @file 引擎入口定位
 * @description 找到 sculta-3d 依赖里 MCP 服务器的入口脚本。
 *
 * 为什么需要绕行：sculta-3d 的 `exports` 只开放了 `.`、`./edge`、`./wasm` 等入口，没有
 * 开放 `./bin/*`，所以 `import.meta.resolve('sculta-3d/bin/sculta-mcp.mjs')` 会抛
 * ERR_PACKAGE_PATH_NOT_EXPORTED。这里先解析包根（`lib/index.mjs`），再从包内相对
 * 路径拿到 `bin/sculta-mcp.mjs`。
 */

import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

/** 引擎包名；升级上游时只改这一处版本约束（见 package.json）。 */
export const ENGINE_PACKAGE = 'sculta-3d'

/** 引擎 MCP 服务器脚本在包内的相对路径。 */
export const ENGINE_ENTRY = join('bin', 'sculta-mcp.mjs')

/**
 * 解析引擎 MCP 入口的绝对路径。
 *
 * @param {object} [options] - 测试注入点
 * @param {(specifier: string) => string} [options.resolve] - 解析器，默认用 Node 的 require.resolve
 * @returns {string} 入口脚本的绝对路径
 * @throws {Error} 依赖缺失或包内缺少入口时，给出可执行的修复建议
 */
export function resolveEngineEntry(options = {}) {
  const resolver = options.resolve ?? defaultResolve
  let packageMain
  try {
    packageMain = resolver(ENGINE_PACKAGE)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `sculta: 找不到引擎依赖 ${ENGINE_PACKAGE}（${reason}）。` +
        '请在插件目录执行 npm install，或重新安装本插件。',
    )
  }
  const entry = join(dirname(packageMain), '..', ENGINE_ENTRY)
  if (!existsSync(entry)) {
    throw new Error(
      `sculta: ${ENGINE_PACKAGE} 里没有 ${ENGINE_ENTRY}，该版本布局可能已变化。` +
        '请检查上游版本，或在 src/sculta/engine-path.mjs 调整入口路径。',
    )
  }
  return resolve(entry)
}

/**
 * 默认解析器：从本文件出发解析包主入口。
 *
 * @param {string} specifier - 包名
 * @returns {string} 包主入口的绝对路径
 */
function defaultResolve(specifier) {
  return createRequire(import.meta.url).resolve(specifier)
}
