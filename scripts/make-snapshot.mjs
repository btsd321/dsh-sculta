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
import { schemaBytes, toolSurface } from '../test/helpers/tool-surface.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SNAPSHOT = join(ROOT, 'test', 'snapshots', 'tools.json')

/** schema 体积预算相对当前实测值的余量：上游偶尔加一个可选参数，留 10% 免得每次都要改。 */
const SCHEMA_HEADROOM = 1.1

const client = await startServer()
try {
  const init = await initialize(client)
  const response = await client.request('tools/list', {})
  const tools = response.result?.tools
  if (!Array.isArray(tools) || tools.length === 0) {
    // 空工具面写进快照会让契约测试从此形同虚设。
    throw new Error('引擎没有返回工具列表，拒绝覆盖快照')
  }
  const snapshot = {
    engine: init.result.serverInfo,
    maxSchemaBytes: Math.ceil(schemaBytes(tools) * SCHEMA_HEADROOM),
    tools: toolSurface(tools),
  }
  await mkdir(dirname(SNAPSHOT), { recursive: true })
  await writeFile(SNAPSHOT, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
  process.stdout.write(`已写入 ${SNAPSHOT}\n`)
} finally {
  await client.close()
}
