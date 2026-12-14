/**
 * @file 工具面摘要
 * @description 把 `tools/list` 的原始响应投影成可稳定比对的结构。快照生成脚本与契约测试
 * 共用同一份实现，避免两处表达式各自演化导致契约测试因错误原因失败。
 */

/**
 * @typedef {object} RawTool
 * @property {string} name - 工具名
 * @property {{ required?: readonly string[], properties?: Record<string, unknown> }} [inputSchema] - 输入模式
 */

/**
 * @typedef {object} ToolSurfaceEntry
 * @property {string} name - 工具名
 * @property {string[]} required - 必填参数名（排序后）
 * @property {string[]} properties - 全部参数名（排序后）
 */

/**
 * 投影工具面。
 *
 * JSON Schema 的 `required` 是**字符串数组**，对数组用 `Object.keys()` 只会得到下标，
 * 因此这里直接取数组值排序。
 *
 * @param {readonly RawTool[]} tools - `tools/list` 返回的工具
 * @returns {ToolSurfaceEntry[]} 按工具名排序的摘要
 */
export function toolSurface(tools) {
  return tools
    .map(tool => ({
      name: tool.name,
      required: [...(tool.inputSchema?.required ?? [])].sort(),
      properties: Object.keys(tool.inputSchema?.properties ?? {}).sort(),
    }))
    .sort((left, right) => left.name.localeCompare(right.name))
}

/**
 * 工具定义的字节体积，用于守住提示词预算。
 *
 * @param {readonly RawTool[]} tools - `tools/list` 返回的工具
 * @returns {number} UTF-8 字节数
 */
export function schemaBytes(tools) {
  return Buffer.byteLength(JSON.stringify(tools), 'utf8')
}
