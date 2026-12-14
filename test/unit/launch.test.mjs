/**
 * @file 引擎启动配置单元测试
 * @description 覆盖 Node/Electron 启动方式、日志参数与 stdio 连接默认值。
 */

import test from 'node:test'
import assert from 'node:assert/strict'

import { LAUNCHER_ENTRY, buildLaunchConfig } from '../../src/sculta/launch.mjs'

test('默认用当前进程映像启动，并显式声明 Electron 的 Node 语义', () => {
  const config = buildLaunchConfig({
    root: 'C:/work',
    serverName: 'sculta',
    execPath: 'C:/dsh/DeepSeek Harness.exe',
    isElectron: true,
  })
  assert.equal(config.command, 'C:/dsh/DeepSeek Harness.exe')
  assert.equal(config.env.ELECTRON_RUN_AS_NODE, '1')
  assert.deepEqual(config.args, [LAUNCHER_ENTRY, '--root', 'C:/work'])
})

test('显式 npm 版 Node 时不再设置 Electron 变量', () => {
  const config = buildLaunchConfig({
    root: 'C:/work',
    serverName: 'sculta',
    nodePath: 'C:/node/node.exe',
    isElectron: true,
  })
  assert.equal(config.command, 'C:/node/node.exe')
  assert.equal('ELECTRON_RUN_AS_NODE' in config.env, false)
})

test('开启日志时把日志文件传给启动器', () => {
  const config = buildLaunchConfig({ root: 'C:/work', serverName: 'sculta', log: true, isElectron: false })
  const logIndex = config.args.indexOf('--log')
  assert.ok(logIndex > 0)
  assert.match(
    String(config.args[logIndex + 1]).replaceAll('\\', '/'),
    /^C:\/work\/\.sculta\/mcp\.jsonl$/,
  )
})

test('关闭重连并要求启动失败显式抛错', () => {
  const config = buildLaunchConfig({ root: 'C:/work', serverName: 'sculta', isElectron: false })
  assert.equal(config.failOnStartupError, true)
  assert.deepEqual(config.reconnect, { enabled: false })
  assert.equal(config.transport, 'stdio')
  assert.equal(config.cwd, 'C:/work')
})
