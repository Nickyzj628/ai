import { defineConfig } from "tsdown";

// 每个入口打成一个完整文件：入口间的共享代码会被各自复制一份（约1KB），
// 换来产物里没有额外chunk，dist一眼能看明白
const shared = {
	outDir: "dist",
	format: "esm",
	dts: true,
	platform: "node",
	minify: true,
	// 多入口不能开codeSplitting=false，所以一个入口一个配置
	outputOptions: { codeSplitting: false },
} as const;

export default defineConfig([
	{
		...shared,
		// 库唯一入口：Agent循环、内置工具、compact、辅助方法
		entry: { index: "src/index.ts" },
		// 第一个配置负责清理dist
		clean: true,
	},
	{
		...shared,
		// MCP单独一个子路径，避免MCP SDK跟着库用户一起加载
		entry: { "tools/mcp": "src/tools/mcp.ts" },
		clean: false,
	},
	{
		...shared,
		// CLI入口，独立产物，任何库入口都不会引用它
		entry: { cli: "src/cli.ts" },
		clean: false,
	},
]);
