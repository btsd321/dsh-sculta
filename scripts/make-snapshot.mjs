/**
 * @file 契约快照生成
 * @description 引擎升级后重新生成 `test/snapshots/tools.json`，让工具面的变化显式出现在
 *              diff 里，而不是悄悄改变提示词预算。
 *
 * 用法：`node scripts/make-snapshot.mjs`
 */

import { writeFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { initialize, startServer } from '../test/helpers/spawn-server.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SNAPSHOT = join(ROOT, 'test', 'snapshots', 'tools.json')

const client = await startServer()
try {
  const init = await initialize(client)
  const response = await client.request('tools/list', {})
  const tools = response.result.tools
  const snapshot = {
    engine: init.result.serverInfo,
    maxSchemaBytes: Math.ceil((Buffer.byteLength(JSON.stringify(tools), 'utf8') * 11) / 10),
    tools: tools
      .map(/** @param {any} tool */ tool => ({
        name: tool.name,
        required: Object.keys(tool.inputSchema.required ?? {}).sort(),
        properties: Object.keys(tool.inputSchema.properties ?? {}).sort(),
      }))
      .sort((/** @type {any} */ a, /** @type {any} */ b) => a.name.localeCompare(b.name)),
  }
  await mkdir(dirname(SNAPSHOT), { recursive: true })
  await writeFile(SNAPSHOT, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
  process.stdout.write(`已写入 ${SNAPSHOT}\n`)
} finally {
  await client.close()
}
