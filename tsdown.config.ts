import { defineConfig } from "tsdown";

export default defineConfig({
	entry: [
		// 库唯一入口（MCP单独一个子路径，避免MCP SDK跟着库用户一起加载）
		"src/index.ts",
		"src/tools/mcp.ts",
		// CLI 入口（独立产物，任何库入口都不会引用它）
		"src/cli.ts",
	],
	outDir: "dist",
	format: "esm",
	dts: true,
	platform: "node",
	clean: true,
	minify: true,
	// 保留源码目录结构：一个模块一个产物，模块图完全由import决定，
	// 库入口不会因为"共享chunk"把TUI/CLI代码连带打进来
	unbundle: true,
	root: "src",
	// 固定文件名，产物可diff、可缓存、堆栈可读
	hash: false,
});
