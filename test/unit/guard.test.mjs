/**
 * @file 输出路径守卫单元测试
 * @description 覆盖路径包含判定（含符号链接解析）、写入路径收集，以及守卫的放行与拒绝行为。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'

import {
  collectWritePaths,
  createRootGuard,
  deepestExistingAncestor,
  isInside,
  isInsideReal,
} from '../../src/sculta/guard.mjs'

/** 守卫会解析真实路径，因此测试根目录必须是真实存在的目录。 */
const ROOT = await mkdtemp(join(tmpdir(), 'sculta-guard-'))
process.on('exit', () => void rm(ROOT, { recursive: true, force: true }))

const guard = createRootGuard({ serverName: 'sculta', rootOf: () => ROOT })

test('isInside 接受根目录本身与其子路径', () => {
  assert.equal(isInside(ROOT, ROOT), true)
  assert.equal(isInside(ROOT, resolve(ROOT, 'out/part.glb')), true)
})

test('isInside 拒绝上级目录与兄弟目录', () => {
  assert.equal(isInside(ROOT, resolve(ROOT, '..')), false)
  assert.equal(isInside(ROOT, resolve(ROOT, '../escape.glb')), false)
  assert.equal(isInside(ROOT, `${ROOT}-evil/a.glb`), false)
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

  const absolute = guard({
    name: 'mcp__sculta__export',
    arguments: { paths: [resolve(ROOT, '..', 'outside.glb')] },
  })
  assert.match(String(absolute), /超出了本会话的输出根目录/)
})

test('守卫忽略其他服务器的工具，但没有根目录时拒绝而不是放行', () => {
  assert.equal(guard({ name: 'mcp__other__eval', arguments: { out: ['../x'] } }), undefined)
  const unknownAgent = createRootGuard({ serverName: 'sculta', rootOf: () => undefined })
  assert.match(String(unknownAgent({ name: 'mcp__sculta__eval', arguments: { out: ['x.glb'] } })), /没有登记输出根目录/)
})

test('deepestExistingAncestor 找到最近的存在目录', () => {
  const exists = (/** @type {string} */ path) => path === resolve(ROOT, 'out')
  assert.equal(deepestExistingAncestor(resolve(ROOT, 'out/a/b.glb'), exists), resolve(ROOT, 'out'))
})

test('isInsideReal 拒绝经符号链接逃出根目录的目标', () => {
  const linkInRoot = resolve(ROOT, 'link')
  const io = {
    exists: (/** @type {string} */ path) => path === linkInRoot || path === ROOT,
    // root/link 真实指向根目录之外
    realpath: (/** @type {string} */ path) =>
      path === linkInRoot ? resolve(ROOT, '..', 'outside') : path,
  }
  assert.equal(isInsideReal(ROOT, join(linkInRoot, 'file.glb'), io), false)
})

test('isInsideReal 放行真实路径仍在根目录内的目标', () => {
  const outDir = resolve(ROOT, 'out')
  const io = {
    exists: (/** @type {string} */ path) => path === outDir,
    realpath: (/** @type {string} */ path) => path,
  }
  assert.equal(isInsideReal(ROOT, join(outDir, 'part.glb'), io), true)
})
