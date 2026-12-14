/**
 * @file 打包清单校验
 * @description 从 GitHub 安装时 pnpm 按 `files` 打包；漏一个运行期文件就会在用户机器上
 *              变成"插件加载失败"。这里直接比对清单与实际磁盘内容。
 */

import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/** 运行时与展示都必须进包的路径（不含通配符展开）。 */
const REQUIRED = [
  'package.json',
  'cordis.patch.yml',
  'src/index.mjs',
  'src/config.mjs',
  'src/workspace.mjs',
  'src/sculta/engine-path.mjs',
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
  process.exit(1)
}

const manifest = JSON.parse(await import('node:fs/promises').then(fs => fs.readFile(join(ROOT, 'package.json'), 'utf8')))
const files = manifest.files ?? []
for (const entry of ['src', 'bin', 'cordis.patch.yml', 'locale/*.json', 'icon.svg', 'docs']) {
  if (!files.includes(entry)) {
    process.stderr.write(`files 未包含 ${entry}\n`)
    process.exit(1)
  }
}

process.stdout.write(`打包清单：${REQUIRED.length} 个必需文件齐全\n`)
