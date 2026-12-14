import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

import { collectWritePaths, createRootGuard, isInside } from '../../src/sculta/guard.mjs'

const ROOT = resolve('C:/work/project')
const guard = createRootGuard({ serverName: 'sculta', rootOf: () => ROOT })

test('isInside 接受根目录本身与其子路径', () => {
  assert.equal(isInside(ROOT, ROOT), true)
  assert.equal(isInside(ROOT, resolve(ROOT, 'out/part.glb')), true)
})

test('isInside 拒绝上级目录与兄弟目录', () => {
  assert.equal(isInside(ROOT, resolve(ROOT, '..')), false)
  assert.equal(isInside(ROOT, resolve(ROOT, '../escape.glb')), false)
  assert.equal(isInside('C:/work/project', 'C:/work/project-evil/a.glb'), false)
})

test('collectWritePaths 覆盖 eval 的 out 与 export 的 path/paths', () => {
  assert.deepEqual(collectWritePaths('eval', { out: ['a.glb', 'b.png'] }), ['a.glb', 'b.png'])
  assert.deepEqual(collectWritePaths('export', { path: 'a.stl' }), ['a.stl'])
  assert.deepEqual(collectWritePaths('export', { paths: ['a.svg', 'b.png'] }), ['a.svg', 'b.png'])
  assert.deepEqual(collectWritePaths('inspect', { path: 'ignored' }), [])
})

test('守卫放行工作区内的写入', () => {
  const denial = guard({
    name: 'mcp__sculta__eval',
    arguments: { code: 'a = box(1,1,1)', out: ['parts/a.glb'] },
  })
  assert.equal(denial, undefined)
})

test('守卫拒绝工作区外的相对路径与绝对路径', () => {
  const escape = guard({
    name: 'mcp__sculta__eval',
    arguments: { code: 'a = box(1,1,1)', out: ['../escape.glb'] },
  })
  assert.match(String(escape), /超出了本会话的输出根目录/)

  const absolute = guard({ name: 'mcp__sculta__export', arguments: { paths: ['C:/Windows/x.glb'] } })
  assert.match(String(absolute), /超出了本会话的输出根目录/)
})

test('守卫忽略其他服务器的工具与未登记根目录的调用', () => {
  assert.equal(guard({ name: 'mcp__other__eval', arguments: { out: ['../x'] } }), undefined)
  const unknownAgent = createRootGuard({ serverName: 'sculta', rootOf: () => undefined })
  assert.equal(unknownAgent({ name: 'mcp__sculta__eval', arguments: { out: ['../x'] } }), undefined)
})
