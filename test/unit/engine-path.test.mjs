/**
 * @file 引擎入口定位单元测试
 * @description 覆盖正常解析、依赖缺失与包内布局变化三种场景。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { ENGINE_ENTRY, resolveEngineEntry } from '../../src/sculta/engine-path.mjs'

test('解析到依赖包内的 MCP 入口', () => {
  const entry = resolveEngineEntry()
  assert.ok(entry.endsWith(ENGINE_ENTRY.replaceAll('\\', '/')) || entry.endsWith(ENGINE_ENTRY))
  assert.ok(existsSync(entry), `入口应存在：${entry}`)
})

test('依赖缺失时给出可执行的修复建议', () => {
  try {
    resolveEngineEntry({
      resolve: () => {
        throw new Error("Cannot find module 'sculta-3d'")
      },
    })
    assert.fail('应当抛错')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    assert.match(message, /找不到引擎依赖 sculta-3d/)
    assert.match(message, /npm install/)
  }
})

test('包内布局变化时指出具体缺失路径', () => {
  assert.throws(
    () => resolveEngineEntry({ resolve: () => join('/tmp', 'not-a-package', 'lib', 'index.mjs') }),
    /该版本布局可能已变化/,
  )
})
