// ================================
// 库入口：唯一入口，Agent循环、内置工具、compact、辅助方法都在这里
// @remarks MCP工具不在这里，它依赖MCP SDK，需要时从`@nickyzj2023/ai/mcp`引入
// ================================

export { runAgent } from "./agent.js";
export type { ToolCallEvent, ToolResultEvent } from "./agent.js";
export { nonStream, stream } from "./llm.js";
export type * from "./types.js";
export { compact } from "./utils/compact/index.js";
export { getTime, getWeather } from "./tools/index.js";
export {
	defineModel,
	defineTool,
	estimateTextTokens,
	estimateTokens,
	listModels,
} from "./utils/helper.js";
