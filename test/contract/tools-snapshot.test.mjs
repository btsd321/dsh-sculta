import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import { initialize, startServer } from '../helpers/spawn-server.mjs'

const SNAPSHOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'snapshots', 'tools.json')

test('工具面与快照一致，schema 预算没有漂移', async () => {
  const client = await startServer()
  try {
    await initialize(client)
    const response = await client.request('tools/list', {})
    const tools = response.result.tools
    const actual = tools
      .map(/** @param {any} tool */ tool => ({
        name: tool.name,
        required: Object.keys(tool.inputSchema.required ?? {}).sort(),
        properties: Object.keys(tool.inputSchema.properties ?? {}).sort(),
      }))
      .sort((/** @type {any} */ a, /** @type {any} */ b) => a.name.localeCompare(b.name))

    const expected = JSON.parse(await readFile(SNAPSHOT, 'utf8'))
    assert.deepEqual(actual, expected.tools)

    // 提示词预算：四个工具的定义随每次请求发送，超预算要显式暴露而不是悄悄变胖。
    const bytes = Buffer.byteLength(JSON.stringify(tools), 'utf8')
    assert.ok(
      bytes <= expected.maxSchemaBytes,
      `工具 schema 体积 ${bytes} 字节超过基线 ${expected.maxSchemaBytes}，请确认是否上游新增了参数`,
    )
  } finally {
    await client.close()
  }
})
