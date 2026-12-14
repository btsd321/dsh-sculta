/**
 * @file 引擎子进程测试夹具
 * @description 以真实 stdio 方式拉起 `bin/sculta-mcp.mjs`，提供最小 JSON-RPC 客户端。
 *              集成测试与契约测试共用它，避免各自实现一遍行分帧。
 */

import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'

import { buildLaunchConfig } from '../../src/sculta/launch.mjs'

/**
 * 创建并启动一个引擎进程。
 *
 * @param {object} [options] - 启动选项
 * @param {string} [options.root] - 输出根目录；缺省时新建临时目录
 * @param {readonly string[]} [options.args] - 追加参数
 * @param {boolean} [options.log] - 是否开启引擎会话日志
 * @returns {Promise<{ request: (method: string, params?: unknown) => Promise<any>, notify: (method: string) => void, root: string, child: import('node:child_process').ChildProcess, close: () => Promise<void>, stderr: string[] }>} 客户端
 */
export async function startServer(options = {}) {
  const root = options.root ?? (await mkdtemp(join(tmpdir(), 'sculta-test-')))
  // 用生产侧的启动规格：命令、参数、环境与 cwd 都必须与真实插件一致，
  // 否则这里测的是夹具自己的约定，插件接线坏了也发现不了。
  const launch = buildLaunchConfig({ root, serverName: 'sculta', log: options.log === true })
  const child = spawn(launch.command, [...launch.args, ...(options.args ?? [])], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, ...launch.env },
    cwd: launch.cwd,
  })

  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map()
  /** @type {Map<number, NodeJS.Timeout>} */
  const timers = new Map()
  /** @type {string[]} */
  const stderr = []
  let buffer = ''
  let nextId = 1
  let closed = false

  /**
   * 让所有等待中的请求失败，并清掉它们的计时器。
   *
   * @param {string} reason - 失败原因
   */
  const rejectAll = reason => {
    for (const [id, timer] of timers) {
      clearTimeout(timer)
      timers.delete(id)
    }
    for (const id of [...pending.keys()]) {
      const settle = pending.get(id)
      pending.delete(id)
      // 统一以错误失败：子进程已退出，这一批请求不会再有响应。
      settle?.({ error: { code: -32000, message: reason } })
    }
  }

  child.on('error', error => rejectAll(`无法启动引擎进程：${error.message}`))
  child.on('exit', (code, signal) => {
    closed = true
    rejectAll(`引擎进程已退出（code=${String(code)}, signal=${String(signal)}）：${stderr.join('')}`)
  })
  // 子进程提前退出后继续写 stdin 会触发 EPIPE；没有监听器时它是未捕获异常。
  child.stdin.on('error', error => rejectAll(`写入引擎 stdin 失败：${error.message}`))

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
        let message
        try {
          message = JSON.parse(line)
        } catch {
          // 引擎偶尔会往 stdout 打非 JSON 行；记录下来，别让它变成未捕获异常。
          stderr.push(`${line}\n`)
          index = buffer.indexOf('\n')
          continue
        }
        if (typeof message.id === 'number') {
          pending.get(message.id)?.(message)
          pending.delete(message.id)
          const timer = timers.get(message.id)
          if (timer !== undefined) {
            clearTimeout(timer)
            timers.delete(message.id)
          }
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
      const timer = setTimeout(() => {
        timers.delete(id)
        pending.delete(id)
        reject(new Error(`sculta-mcp 未在 30s 内响应 ${method}：${stderr.join('')}`))
      }, 30_000)
      timers.set(id, timer)
      pending.set(id, message => {
        if (message.error !== undefined) {
          reject(new Error(`sculta-mcp ${method} 返回错误：${JSON.stringify(message.error)}`))
          return
        }
        resolve(message)
      })
      if (closed) {
        reject(new Error(`引擎进程已退出，无法发送 ${method}：${stderr.join('')}`))
        return
      }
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

  /**
   * 结束引擎进程，并在夹具自建根目录时回收它。
   *
   * @returns {Promise<void>} 进程退出且目录清理完成后 resolve
   */
  const close = async () => {
    rejectAll('引擎进程正在关闭')
    child.stdin.end()
    // 被信号杀掉的子进程 exitCode 仍是 null，必须同时看 signalCode，否则这里会永久挂住。
    if (child.exitCode === null && child.signalCode === null) {
      child.kill()
      await new Promise(resolve => {
        const timer = setTimeout(() => {
          child.kill('SIGKILL')
          resolve(undefined)
        }, 5_000)
        child.once('exit', () => {
          clearTimeout(timer)
          resolve(undefined)
        })
      })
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
