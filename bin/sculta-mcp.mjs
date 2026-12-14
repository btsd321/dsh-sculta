#!/usr/bin/env node
/**
 * @file 引擎启动器
 * @description DSH 以 stdio MCP 服务器的方式拉起本脚本；它校验参数、归一化环境，
 *              然后把自己换成 sculta 引擎的入口进程（同一个进程，不额外 spawn）。
 *
 * 之所以要有这一层：
 * - 宿主只承诺传入 `--root`，引擎只认 `SCULTA_MCP_ROOT`；转换只应有一处。
 * - 引擎依赖缺失、根目录不存在这类错误要给出中文定位信息，而不是一段 Node 堆栈。
 */

import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { engineArgs, engineEnv, normalizeRoot, parseArgs } from '../src/sculta/launch-args.mjs'
import { resolveEngineEntry } from '../src/sculta/engine-path.mjs'

const EXIT_USAGE = 2
const EXIT_FAILURE = 1

try {
  const { root: rawRoot, log, passthrough } = parseArgs(process.argv.slice(2))
  const root = normalizeRoot(rawRoot)
  if (!existsSync(root)) await mkdir(root, { recursive: true })
  // 会话日志的父目录由这里补齐：引擎只负责写文件，不会建目录。
  if (log !== '' && !existsSync(dirname(log))) await mkdir(dirname(log), { recursive: true })

  const entry = resolveEngineEntry()
  // 1. 归一化环境：引擎与宿主之间的唯一约定点
  process.env = /** @type {NodeJS.ProcessEnv} */ (engineEnv(process.env, { root, log }))
  // 2. 收敛 argv：引擎自己会再解析一次参数，交给它的只应有转发项
  process.argv = [process.argv[0] ?? process.execPath, entry, ...engineArgs({ passthrough })]
  // 3. 同进程接管：引擎入口在模块顶层启动 JSON-RPC 循环
  await import(pathToFileURL(entry).href)
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error)
  // stderr 是管道时写入是异步的，必须等写完再退出，否则错误信息会被截断。
  const text = /^sculta(-mcp)?:/.test(reason) ? `${reason}\n` : `sculta-mcp: ${reason}\n`
  await new Promise(resolve => process.stderr.write(text, resolve))
  process.exit(reason.includes('必须提供 --root') ? EXIT_USAGE : EXIT_FAILURE)
}
