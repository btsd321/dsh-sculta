/**
 * @file 输出根目录解析
 * @description 把配置里的 `root` 语义翻译成引擎进程实际写入的绝对目录。
 *
 * 约束：
 * - 返回的目录必须已存在，否则 sculta 的 `--root` 会直接失败；这里负责创建。
 * - 只有 Host 侧能决定目录，模型给的路径一律不进这一层（详见 references/practices 的
 *   workingDirectory 说明）。
 */

import { mkdir, realpath } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'

/** 模型文件在会话工作区里的固定子目录名；留空表示直接写工作区根。 */
const SCULTA_SUBDIR = ''

/**
 * 按配置解析输出根目录。
 *
 * @param {object} options - 解析输入
 * @param {string} options.root - 配置里的 root 取值
 * @param {string} [options.cwd] - 已解析的会话工作区；root=workspace 时使用
 * @param {string} [options.defaultDirectory] - 部署默认目录；root=default 时使用
 * @returns {string} 绝对路径
 * @throws {Error} root=workspace 但拿不到 cwd，或 root 不是绝对路径时
 */
export function resolveRoot({ root, cwd, defaultDirectory }) {
  const mode = root.trim()
  if (mode === 'workspace') {
    if (cwd === undefined || cwd === '') {
      throw new Error('sculta: root=workspace 需要会话工作区，但当前没有可用目录')
    }
    return resolve(cwd, SCULTA_SUBDIR)
  }
  if (mode === 'default') {
    if (defaultDirectory === undefined || defaultDirectory === '') {
      throw new Error('sculta: root=default 需要部署默认目录，但 workingDirectory 没有提供')
    }
    return resolve(defaultDirectory, SCULTA_SUBDIR)
  }
  if (!isAbsolute(mode)) {
    throw new Error(`sculta: root 必须是 workspace、default 或绝对路径，收到 "${root}"`)
  }
  return resolve(mode)
}

/**
 * 确保目录存在。
 *
 * @param {string} dir - 绝对目录
 * @returns {Promise<string>} 同一个绝对目录
 * @throws {Error} 目录无法创建时，错误信息带路径与原因
 */
export async function ensureDirectory(dir) {
  try {
    await mkdir(dir, { recursive: true })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(`sculta: 无法创建输出目录 ${dir}：${reason}`)
  }
  return dir
}

/**
 * 取目录的真实路径，供路径守卫比对（符号链接会把词法判定骗过去）。
 *
 * @param {string} dir - 绝对目录
 * @returns {Promise<string>} 解析符号链接后的绝对路径
 */
export async function realRoot(dir) {
  return realpath(dir)
}
