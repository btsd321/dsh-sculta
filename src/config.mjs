/**
 * @file 插件配置模式
 * @description 定义 dsh-sculta 在 profile `cordis.patch.yml` 里可配置的字段。
 *
 * 设计约束：
 * - 每个字段都有默认值，因此补丁行可以写 `config: {}`，用户只覆盖想改的那一项。
 * - 这里只暴露"宿主侧决策"（隔离粒度、输出根目录、超时），不暴露 Sculta 语言本身的
 *   开关——语言能力由上游 sculta-3d 版本决定，插件不重复建模。
 */

import z from '@deepseek-ai/schemastery'

/** 隔离粒度：`agent` 为每个 Agent 挂一个引擎进程，`host` 为整个 Host 共用一个。 */
const ISOLATION = ['agent', 'host']

/** 输出根目录语义：`workspace` 跟随会话工作区，`default` 用部署默认目录，其他值按绝对路径处理。 */
export const ROOT_MODES = ['workspace', 'default']

export const Config = z.object({
  isolation: z
    .union(ISOLATION)
    .default('agent')
    .description(
      '引擎进程的隔离粒度。agent：每个会话各一个引擎，场景互不污染；host：整个 Host 共用一个。',
    ),
  root: z
    .string()
    .default('workspace')
    .description(
      '模型文件的输出根目录。workspace 跟随会话工作区，default 用部署默认目录，其他值按绝对路径处理。',
    ),
  serverName: z
    .string()
    .default('sculta')
    .pattern(/^[A-Za-z0-9_-]{1,32}$/)
    .description(
      'MCP 服务器名，决定工具名 mcp__<serverName>__<tool>。只允许字母、数字、下划线与连字符，' +
        '且不超过 32 个字符，与官方桥的命名规则一致。',
    ),
  nodePath: z
    .string()
    .default('')
    .description('启动引擎进程用的 Node 可执行文件；留空时复用当前 Host 的进程映像。'),
  launchTimeoutMs: z
    .natural()
    .default(30_000)
    .description('单次引擎进程从启动到工具同步完成的时间预算（毫秒）。'),
  toolCallTimeoutMs: z
    .natural()
    .default(120_000)
    .description('单次建模工具调用的超时（毫秒）。'),
  log: z
    .boolean()
    .default(false)
    .description('是否把引擎的 JSONL 会话日志写到 <root>/.sculta/mcp.jsonl。'),
})
