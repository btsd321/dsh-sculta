/**
 * @file 启动器参数单元测试
 * @description 覆盖参数解析、根目录归一化，以及传给引擎的环境变量与转发参数。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

import {
  ENGINE_LOG_ENV,
  ENGINE_ROOT_ENV,
  engineArgs,
  engineEnv,
  normalizeRoot,
  parseArgs,
} from '../../src/sculta/launch-args.mjs'

test('parseArgs 抽出 --root 与 --log，其余原样保留', () => {
  const parsed = parseArgs(['--root', 'C:/work/a', '--log', 'C:/work/a/log.jsonl', '--verbose'])
  assert.equal(parsed.root, 'C:/work/a')
  assert.equal(parsed.log, 'C:/work/a/log.jsonl')
  assert.deepEqual(parsed.passthrough, ['--verbose'])
})

test('parseArgs 在同名选项重复时以最后一次为准', () => {
  const parsed = parseArgs(['--root', 'a', '--root', 'b'])
  assert.equal(parsed.root, 'b')
})

test('parseArgs 缺少选项值时得到空串，且不吞掉下一个选项', () => {
  const parsed = parseArgs(['--root', '--verbose'])
  assert.equal(parsed.root, '')
  assert.deepEqual(parsed.passthrough, ['--verbose'])
})

test('normalizeRoot 把相对路径解析到给定基准', () => {
  assert.equal(normalizeRoot('models', 'C:/work'), resolve('C:/work', 'models'))
})

test('normalizeRoot 保留绝对路径且去掉首尾空白', () => {
  const absolute = resolve('C:/work/models')
  assert.equal(normalizeRoot(`  ${absolute}  `), absolute)
})

test('normalizeRoot 拒绝空值并说明用途', () => {
  assert.throws(() => normalizeRoot('   '), /必须提供 --root/)
})

test('engineEnv 写入根目录，未配置日志时不写日志变量', () => {
  const env = engineEnv({ PATH: '/usr/bin' }, { root: 'C:/work', log: '' })
  assert.equal(env[ENGINE_ROOT_ENV], 'C:/work')
  assert.equal(env.PATH, '/usr/bin')
  assert.equal(ENGINE_LOG_ENV in env, false)
})

test('engineEnv 配置日志时写入日志变量', () => {
  const env = engineEnv({}, { root: 'C:/work', log: 'C:/work/.sculta/mcp.jsonl' })
  assert.equal(env[ENGINE_LOG_ENV], 'C:/work/.sculta/mcp.jsonl')
})

test('engineArgs 只转发非启动器参数，根目录与日志走环境', () => {
  assert.deepEqual(engineArgs({ passthrough: ['--verbose'] }), ['--verbose'])
  assert.deepEqual(engineArgs({ passthrough: [] }), [])
})
