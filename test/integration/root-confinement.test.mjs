import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

import { initialize, startServer } from '../helpers/spawn-server.mjs'

test('引擎把相对路径写在根目录内', async () => {
  const client = await startServer()
  try {
    await initialize(client)

    const inside = await client.request('tools/call', {
      name: 'eval',
      arguments: { code: 'ok = box(1, 1, 1)', strict: true, out: ['inside.glb'] },
    })
    assert.equal(inside.result.isError, false)

    const entries = await readdir(client.root)
    assert.ok(entries.includes('inside.glb'))
    const bytes = await readFile(join(client.root, 'inside.glb'))
    assert.equal(bytes.subarray(0, 4).toString('ascii'), 'glTF')
  } finally {
    await client.close()
  }
})
