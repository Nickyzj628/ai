// ================================
// 产物边界检查：库入口的模块图里绝不能出现 CLI / TUI 等界面代码
// 用法：node scripts/check-dist.mjs
// ================================

import { readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = resolve(ROOT, "dist");
const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));

/** 被禁止进入库模块图的相对产物路径 */
const FORBIDDEN_FILES = [/^cli\.mjs$/, /^interfaces\//];

/** 被禁止进入库模块图的外部依赖（界面 / 进程相关） */
const FORBIDDEN_SPECIFIERS = [
	"@wterm/markdown",
	"node:readline",
	"node:readline/promises",
	"node:child_process",
];

// 注意：产物是压缩过的单行代码，不能要求import出现在行首/文件开头，否则只会匹配到第一条
const IMPORT_RE =
	/\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"`]([^'"`]+)['"`]|\bimport\s*['"`]([^'"`]+)['"`]|\bimport\(\s*['"`]([^'"`]+)['"`]\s*\)/g;

/** 收集exports/bin里声明的产物文件（只取以.mjs结尾的，如./package.json会跳过） */
const collectMjs = (value, out = []) => {
	if (typeof value === "string") {
		if (value.endsWith(".mjs")) {
			out.push(relative(DIST, resolve(ROOT, value)).replaceAll("\\", "/"));
		}
		return out;
	}
	if (value && typeof value === "object") {
		for (const child of Object.values(value)) {
			collectMjs(child, out);
		}
	}
	return out;
};

/** 收集exports里声明的类型产物，用于确认dist没有漏掉.d.mts */
const collectTypes = (value, out = []) => {
	if (typeof value === "string") {
		if (value.endsWith(".d.mts")) {
			out.push(relative(DIST, resolve(ROOT, value)).replaceAll("\\", "/"));
		}
		return out;
	}
	if (value && typeof value === "object") {
		for (const child of Object.values(value)) {
			collectTypes(child, out);
		}
	}
	return out;
};

const errors = [];

/** 静态解析一个产物文件的依赖（相对路径 + 外部裸模块） */
const parseImports = (file) => {
	const source = readFileSync(resolve(DIST, file), "utf8");
	return [...source.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3]);
};

const exportedFiles = [...new Set(collectMjs(pkg.exports))];
const binFiles = [...new Set(collectMjs(pkg.bin))];

// 1. exports/bin 指向的产物必须真的存在，否则用户import时才会炸
for (const file of [...exportedFiles, ...binFiles]) {
	try {
		readFileSync(resolve(DIST, file));
	} catch {
		errors.push(`exports/bin指向的产物不存在：dist/${file}`);
	}
}

// 2. exports里声明的类型产物也必须存在，否则消费方TS解析失败
for (const file of collectTypes(pkg.exports)) {
	try {
		readFileSync(resolve(DIST, file));
	} catch {
		errors.push(`exports声明的类型产物不存在：dist/${file}`);
	}
}

// 3. CLI产物必须带shebang，否则Linux/macOS全局安装后`ai`无法直接执行
const cliFile = binFiles[0];
if (cliFile) {
	try {
		const shebang = readFileSync(resolve(DIST, cliFile), "utf8").split("\n")[0];
		if (!shebang?.startsWith("#!")) {
			errors.push(`bin产物缺少shebang：dist/${cliFile}`);
		}
	} catch {
		// 文件不存在已在第1步报告过
	}
}

// 4. 遍历所有exports入口的模块图，确认没有混入CLI/TUI
//    注意：bin指向的cli.mjs不在这里排除，若它也出现在exports里，说明库用户能import到CLI，同样要拦下
const visited = new Set();
const queue = [...exportedFiles];
/** 外部依赖 → 引用它的产物文件 */
const externals = new Map();

while (queue.length > 0) {
	const file = queue.pop();
	if (visited.has(file)) continue;
	visited.add(file);

	let imports;
	try {
		imports = parseImports(file);
	} catch {
		throw new Error(`产物缺失：dist/${file}（先执行 pnpm build）`);
	}

	for (const spec of imports) {
		if (spec.startsWith(".")) {
			// 产物内部引用均为带扩展名的相对路径
			const target = relative(
				DIST,
				resolve(DIST, dirname(file), spec),
			).replaceAll("\\", "/");
			queue.push(target);
			continue;
		}
		const owners = externals.get(spec) ?? [];
		owners.push(file);
		externals.set(spec, owners);
	}
}

for (const file of visited) {
	if (FORBIDDEN_FILES.some((re) => re.test(file))) {
		errors.push(`库模块图里混入了界面/CLI 产物：dist/${file}`);
	}
}

for (const spec of FORBIDDEN_SPECIFIERS) {
	const owners = externals.get(spec);
	if (owners) {
		errors.push(
			`库模块图里引用了 ${spec}（来源：${owners.map((f) => `dist/${f}`).join("、")}）`,
		);
	}
}

if (errors.length > 0) {
	console.error("✖ 产物边界检查失败：");
	for (const error of errors) console.error(`  - ${error}`);
	process.exit(1);
}

console.log(
	`✔ 产物边界检查通过：库入口共 ${visited.size} 个产物文件，未引入 CLI/TUI（${[...externals.keys()].filter((s) => !s.startsWith("node:")).join(", ")}）`,
);
