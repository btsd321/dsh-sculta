/**
 * @file 会话日志集成测试
 * @description 开启 `log` 后，启动器必须先把日志目录建好，引擎才会写出 JSONL 会话记录。
 *              这条路径此前只靠代码推断，没有真实子进程验证。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { initialize, startServer } from '../helpers/spawn-server.mjs'
import { JOURNAL_RELATIVE } from '../../src/sculta/launch.mjs'

test('开启日志后引擎写出会话记录', async () => {
  const client = await startServer({ log: true })
  try {
    await initialize(client)
    const call = await client.request('tools/call', {
      name: 'eval',
      arguments: { code: 'logged = box(1, 1, 1)', strict: true },
    })
    assert.equal(call.result.isError, false)

    const journal = join(client.root, JOURNAL_RELATIVE)
    const info = await stat(journal)
    assert.ok(info.size > 0, '会话日志不应为空')
    const first = (await readFile(journal, 'utf8')).trim().split('\n')[0]
    assert.doesNotThrow(() => JSON.parse(String(first)), '每条会话记录都应是 JSON')
  } finally {
    await client.close()
  }
})
