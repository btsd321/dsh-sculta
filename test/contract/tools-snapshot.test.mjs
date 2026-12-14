/**
 * @file 工具面契约快照测试
 * @description 启动真实引擎，比对 tools/list 的工具名、必填项与参数集合，并守住 schema 体积预算。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import { initialize, startServer } from '../helpers/spawn-server.mjs'
import { schemaBytes, toolSurface } from '../helpers/tool-surface.mjs'

const SNAPSHOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'snapshots', 'tools.json')

test('工具面与快照一致，schema 预算没有漂移', async () => {
  const client = await startServer()
  try {
    const init = await initialize(client)
    const response = await client.request('tools/list', {})
    const tools = response.result.tools

    const expected = JSON.parse(await readFile(SNAPSHOT, 'utf8'))
    assert.deepEqual(toolSurface(tools), expected.tools)
    // 引擎版本变化会改变网格密度与工具描述，必须显式暴露而不是悄悄漂移。
    assert.deepEqual(init.result.serverInfo, expected.engine)

    // 提示词预算：四个工具的定义随每次请求发送，超预算要显式暴露而不是悄悄变胖。
    const bytes = schemaBytes(tools)
    assert.ok(
      bytes <= expected.maxSchemaBytes,
      `工具 schema 体积 ${bytes} 字节超过基线 ${expected.maxSchemaBytes}，请确认是否上游新增了参数`,
    )
  } finally {
    await client.close()
  }
})
