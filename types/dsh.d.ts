/**
 * @file DSH 提供的包的本地类型垫片
 * @description `@deepseek-ai/*` 由 DSH 的运行时拦截层解析，不在本仓库的 node_modules
 *              里，因此 `tsc --checkJs` 找不到声明。这里只声明本插件实际用到的成员，
 *              不复制上游类型——真正的契约以上游包为准。
 */

declare module '@deepseek-ai/schemastery' {
  /** schemastery 的链式构造器；字段级签名随上游版本变化，这里按最小可用面声明。 */
  interface Schema {
    /** 校验并套用默认值，返回解析后的配置对象。 */
    (input?: Record<string, unknown>): Record<string, any>
    default(value: unknown): Schema
    description(value: string): Schema
    required(): Schema
    pattern(value: RegExp): Schema
    min(value: number): Schema
    max(value: number): Schema
    step(value: number): Schema
    natural(): Schema
  }

  interface Schemastery {
    object(shape: Record<string, Schema>): Schema
    union(values: readonly (string | Schema)[]): Schema
    string(): Schema
    number(): Schema
    boolean(): Schema
    natural(): Schema
    dict(value: unknown): Schema
    const(value: unknown): Schema
  }

  const z: Schemastery
  export default z
}

declare module '@deepseek-ai/dsh-mcp-client' {
  /** 一个已挂载的服务器实例。 */
  interface ServerInstance {
    /** 激活完成后解析为连接状态句柄。 */
    ready: Promise<unknown>
    /** 停止实例并等待拆除。 */
    dispose(): Promise<unknown>
  }

  /** 校验、挂载、探测 MCP 服务器。 */
  export class McpClientHost {
    constructor(ctx: unknown)
    validate(config: Record<string, unknown>, path: readonly string[]): unknown
    mount(config: unknown): ServerInstance
  }

  /** 服务器配置模式，可直接调用以套用默认值。 */
  export const Config: (input: Record<string, unknown>) => unknown
}
