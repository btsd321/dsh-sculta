/**
 * @file 插件配置模式单元测试
 * @description 覆盖默认值、服务器名命名约束与超时字段的类型约束。配置由 DSH 的 schemastery
 *              校验，这里用同一版本在本地复现，避免把 schema 写错却只能等插件加载时才发现。
 */

import test from 'node:test'
import assert from 'node:assert/strict'

import { Config } from '../../src/config.mjs'

test('空配置套用全部默认值', () => {
  const resolved = Config({})
  assert.equal(resolved.isolation, 'agent')
  assert.equal(resolved.root, 'workspace')
  assert.equal(resolved.serverName, 'sculta')
  assert.equal(resolved.nodePath, '')
  assert.equal(resolved.launchTimeoutMs, 30_000)
  assert.equal(resolved.toolCallTimeoutMs, 120_000)
  assert.equal(resolved.log, false)
})

test('serverName 只接受官方桥允许的字符集', () => {
  assert.equal(Config({ serverName: 'sculta-2_x' }).serverName, 'sculta-2_x')
  assert.throws(() => Config({ serverName: 'has space' }))
  assert.throws(() => Config({ serverName: 'a'.repeat(33) }))
})

test('isolation 只接受 agent 与 host', () => {
  assert.equal(Config({ isolation: 'host' }).isolation, 'host')
  assert.throws(() => Config({ isolation: 'session' }))
})

test('超时字段必须是非负整数', () => {
  assert.equal(Config({ toolCallTimeoutMs: 0 }).toolCallTimeoutMs, 0)
  assert.throws(() => Config({ toolCallTimeoutMs: -1 }))
})
