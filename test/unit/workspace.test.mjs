/**
 * @file 输出根目录单元测试
 * @description 覆盖 root 语义解析，以及输出目录创建的成功与失败路径。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { ensureDirectory, resolveRoot } from '../../src/workspace.mjs'

test('root=workspace 跟随会话工作区', () => {
  assert.equal(resolveRoot({ root: 'workspace', cwd: 'C:/work/project' }), resolve('C:/work/project'))
})

test('root=default 使用部署默认目录', () => {
  assert.equal(
    resolveRoot({ root: 'default', defaultDirectory: 'C:/dsh/default' }),
    resolve('C:/dsh/default'),
  )
})

test('root 为绝对路径时原样使用', () => {
  const absolute = resolve('C:/models')
  assert.equal(resolveRoot({ root: absolute }), absolute)
})

test('root=workspace 但没有工作区时报错', () => {
  assert.throws(() => resolveRoot({ root: 'workspace' }), /需要会话工作区/)
})

test('root 为相对路径时拒绝，避免写出不可预期的位置', () => {
  assert.throws(() => resolveRoot({ root: './models' }), /必须是 workspace、default 或绝对路径/)
})

test('ensureDirectory 创建多级目录并可重复调用', async () => {
  const base = await mkdtemp(join(tmpdir(), 'sculta-ws-'))
  try {
    const target = join(base, 'a', 'b', 'c')
    assert.equal(await ensureDirectory(target), target)
    assert.equal((await stat(target)).isDirectory(), true)
    assert.equal(await ensureDirectory(target), target)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('ensureDirectory 目标被文件占用时给出带路径的错误', async () => {
  const base = await mkdtemp(join(tmpdir(), 'sculta-ws-'))
  try {
    const file = join(base, 'occupied')
    await writeFile(file, 'x')
    await assert.rejects(ensureDirectory(join(file, 'nested')), /无法创建输出目录/)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})
