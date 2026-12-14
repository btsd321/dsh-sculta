/**
 * @file 语法门禁
 * @description 零构建项目没有编译期兜底，用 `node --check` 逐个文件确认语法可解析。
 *              比等 DSH 加载插件失败要早得多。
 */

import { readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const run = promisify(execFile)
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIRECTORIES = ['src', 'bin', 'scripts', 'test']

/**
 * 递归收集 `.mjs` 文件。
 *
 * @param {string} dir - 起始目录
 * @returns {Promise<string[]>} 绝对路径列表
 */
async function collect(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await collect(full)))
    else if (entry.name.endsWith('.mjs')) files.push(full)
  }
  return files
}

const missingDirectories = DIRECTORIES.filter(dir => !existsSync(join(ROOT, dir)))
if (missingDirectories.length > 0) {
  process.stderr.write(`语法检查：目录不存在 ${missingDirectories.join(', ')}\n`)
  process.exitCode = 1
}
const files = (
  await Promise.all(
    DIRECTORIES.filter(dir => !missingDirectories.includes(dir)).map(dir => collect(join(ROOT, dir))),
  )
).flat()
let failed = 0
for (const file of files) {
  try {
    await run(process.execPath, ['--check', file])
  } catch (error) {
    failed += 1
    const failure = /** @type {{ stderr?: string, message?: string }} */ (error)
    process.stderr.write(`${relative(ROOT, file)}: ${failure.stderr ?? failure.message ?? ''}\n`)
  }
}
process.stdout.write(`语法检查：${files.length - failed}/${files.length} 通过\n`)
process.exitCode = failed === 0 && missingDirectories.length === 0 ? 0 : 1
