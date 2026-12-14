/**
 * @file 引擎子进程测试夹具
 * @description 以真实 stdio 方式拉起 `bin/sculta-mcp.mjs`，提供最小 JSON-RPC 客户端。
 *              集成测试与契约测试共用它，避免各自实现一遍行分帧。
 */

import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'

/** 启动器绝对路径。 */
export const LAUNCHER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'bin', 'sculta-mcp.mjs')

/**
 * 创建并启动一个引擎进程。
 *
 * @param {object} [options] - 启动选项
 * @param {string} [options.root] - 输出根目录；缺省时新建临时目录
 * @param {readonly string[]} [options.args] - 追加参数
 * @returns {Promise<{ request: (method: string, params?: unknown) => Promise<any>, notify: (method: string) => void, root: string, child: import('node:child_process').ChildProcess, close: () => Promise<void>, stderr: string[] }>} 客户端
 */
export async function startServer(options = {}) {
  const root = options.root ?? (await mkdtemp(join(tmpdir(), 'sculta-test-')))
  const child = spawn(process.execPath, [LAUNCHER, '--root', root, ...(options.args ?? [])], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: process.env,
    // 与 src/sculta/launch.mjs 一致：引擎的相对路径写在这个目录下。
    cwd: root,
  })

  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map()
  /** @type {string[]} */
  const stderr = []
  let buffer = ''
  let nextId = 1

  child.stderr.setEncoding('utf8')
  child.stderr.on('data', chunk => stderr.push(String(chunk)))
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', chunk => {
    buffer += String(chunk)
    let index = buffer.indexOf('\n')
    while (index >= 0) {
      const line = buffer.slice(0, index).trim()
      buffer = buffer.slice(index + 1)
      if (line !== '') {
        const message = JSON.parse(line)
        if (typeof message.id === 'number') {
          pending.get(message.id)?.(message)
          pending.delete(message.id)
        }
      }
      index = buffer.indexOf('\n')
    }
  })

  /**
   * 发送一次请求。
   *
   * @param {string} method - JSON-RPC 方法
   * @param {unknown} [params] - 参数
   * @returns {Promise<any>} 响应
   */
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      const id = nextId
      nextId += 1
      const timer = setTimeout(() => reject(new Error(`sculta-mcp 未在 30s 内响应 ${method}：${stderr.join('')}`)), 30_000)
      pending.set(id, message => {
        clearTimeout(timer)
        resolve(message)
      })
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
    })

  /**
   * 发送一次通知（无 id）。
   *
   * @param {string} method - JSON-RPC 方法
   */
  const notify = method => {
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method })}\n`)
  }

  const close = async () => {
    child.stdin.end()
    if (child.exitCode === null) {
      child.kill()
      await new Promise(resolve => child.once('exit', resolve))
    }
    if (options.root === undefined) await rm(root, { recursive: true, force: true })
  }

  return { request, notify, root, child, close, stderr }
}

/**
 * 完成 initialize 握手。
 *
 * @param {{ request: (method: string, params?: unknown) => Promise<any>, notify: (method: string) => void }} client - 客户端
 * @returns {Promise<any>} initialize 结果
 */
export async function initialize(client) {
  const response = await client.request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'dsh-sculta-test', version: '0' },
  })
  client.notify('notifications/initialized')
  return response
}
