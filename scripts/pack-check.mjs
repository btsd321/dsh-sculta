/**
 * @file 打包清单校验
 * @description 从 GitHub 安装时 pnpm 按 `files` 打包；漏一个运行期文件就会在用户机器上
 *              变成"插件加载失败"。这里直接比对清单与实际磁盘内容。
 */

import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/** 运行时与展示都必须进包的路径（不含通配符展开）。 */
const REQUIRED = [
  'cordis.patch.yml',
  'src/index.mjs',
  'src/config.mjs',
  'src/workspace.mjs',
  'src/sculta/engine-path.mjs',
  'src/sculta/guard.mjs',
  'src/sculta/launch-args.mjs',
  'src/sculta/launch.mjs',
  'src/sculta/mount.mjs',
  'bin/sculta-mcp.mjs',
  'locale/en.json',
  'locale/zh.json',
  'icon.svg',
  'docs/DETAIL.md',
  'docs/DETAIL.zh.md',
  'docs/preview.svg',
  'README.md',
  'README.zh.md',
  'CHANGELOG.md',
  'AGENTS.md',
  'LICENSE',
]

const missing = REQUIRED.filter(path => !existsSync(join(ROOT, path)))
if (missing.length > 0) {
  process.stderr.write(`打包清单缺失文件：\n${missing.map(path => `  - ${path}`).join('\n')}\n`)
  process.exitCode = 1
}

const files = await readManifestFiles()

/**
 * 读取 `files` 清单。
 *
 * @returns {Promise<string[]>} 清单条目
 * @throws {Error} 清单无法解析或不是数组时
 */
async function readManifestFiles() {
  let raw
  try {
    raw = await readFile(join(ROOT, 'package.json'), 'utf8')
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(`无法读取 package.json：${reason}`, { cause: error })
  }
  let manifest
  try {
    manifest = JSON.parse(raw)
  } catch (error) {
    throw new Error('package.json 不是合法 JSON，无法校验打包清单', { cause: error })
  }
  if (!Array.isArray(manifest.files)) throw new Error('package.json 缺少 files 数组')
  return manifest.files
}

/**
 * 判断某个必需文件是否被 `files` 的某一条目覆盖（支持 `dir` 与 `dir/*.json` 两种写法）。
 * `package.json` 由 npm 无条件打包，不参与覆盖判定。
 *
 * @param {string} required - 必需文件的相对路径
 * @returns {boolean} 是否被覆盖
 */
function covered(required) {
  const normalized = required.replaceAll('\\', '/')
  if (normalized === 'package.json') return true
  return files.some(entry => {
    const pattern = String(entry).replaceAll('\\', '/')
    if (pattern === normalized) return true
    if (pattern.endsWith('/*.json') && normalized.endsWith('.json')) {
      return normalized.startsWith(pattern.slice(0, -'/*.json'.length))
    }
    return !pattern.includes('*') && !pattern.includes('.') && normalized.startsWith(`${pattern}/`)
  })
}

const uncovered = REQUIRED.filter(required => !covered(required))
if (uncovered.length > 0) {
  process.stderr.write(`files 未覆盖以下必需文件：\n${uncovered.map(path => `  - ${path}`).join('\n')}\n`)
  process.exitCode = 1
} else {
  process.stdout.write(`打包清单：${REQUIRED.length} 个必需文件齐全\n`)
}
