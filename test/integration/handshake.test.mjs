/**
 * @file 引擎握手与建模集成测试
 * @description 通过真实 stdio 完成 initialize 握手，验证建模、PNG 内联、GLB 导出与 inspect 读取。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { initialize, startServer } from '../helpers/spawn-server.mjs'

test('握手后能建模、写文件并回传内联 PNG', async () => {
  const client = await startServer()
  try {
    const init = await initialize(client)
    assert.equal(init.result.serverInfo.name, 'sculta-mcp')

    const call = await client.request('tools/call', {
      name: 'eval',
      arguments: {
        code: 'part = box(4, 2, 0.4) | cut(cyl(0.5, 1))',
        strict: true,
        out: ['preview.png'],
        view: 'iso',
        size: 256,
      },
    })

    const content = call.result.content
    assert.equal(call.result.isError, false)
    assert.match(content[0].text, /WT=ok/)
    const image = content.find((/** @type {any} */ block) => block.type === 'image')
    assert.ok(image, '应回传内联 PNG')
    const bytes = Buffer.from(image.data, 'base64')
    assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

    const written = await readFile(join(client.root, 'preview.png'))
    assert.deepEqual([...written.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  } finally {
    await client.close()
  }
})

test('导出 GLB 并可通过 inspect 读取场景', async () => {
  const client = await startServer()
  try {
    await initialize(client)
    const call = await client.request('tools/call', {
      name: 'eval',
      arguments: { code: 'part = box(2, 2, 2)', strict: true, out: ['part.glb'] },
    })
    assert.equal(call.result.isError, false)
    const glb = await readFile(join(client.root, 'part.glb'))
    assert.equal(glb.subarray(0, 4).toString('ascii'), 'glTF')

    const inspect = await client.request('tools/call', { name: 'inspect', arguments: {} })
    assert.match(inspect.result.content[0].text, /part/)
  } finally {
    await client.close()
  }
})
