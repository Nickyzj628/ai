# ai

男生自用Coding Agent，参考了[nanopi教学](https://pi-from-scratch.vercel.app/)

不断学习+开发中，当前项目仍属于比nano还简陋的“bare-pi”，but one day...

![demo](demo.gif)

## 安装

```bash
# npm
npm install @nickyzj2023/ai

# yarn
yarn add @nickyzj2023/ai

# pnpm
pnpm add @nickyzj2023/ai
```

## 使用方式

### 在项目里使用

```typescript
// Agent循环、内置工具、compact等辅助方法都可以从入口引入
// 没用到的模块会在构建时摇掉，配置见下一节
import {
  defineModel,
  defineTool,
  getTime,
  getWeather,
  runAgent,
  type Message,
} from "@nickyzj2023/ai";
// 只有MCP要单独引入，因为它会额外引入200kb的MCP SDK
import { loadMCPTools } from "@nickyzj2023/ai/mcp";

const model = defineModel({
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: process.env.APIKEY,
  model: "deepseek-flash",
});

const tools = [
  // 内置工具
  getWeather,
  getTime,
  // MCP工具
  ...(await loadMCPTools({
    exa: {
      type: "streamable_http",
      url: "https://mcp.exa.ai/mcp",
      headers: {
        "x-api-key": "xxxxx",
      },
    },
  })),
  // 自定义工具
  defineTool("square", "把一个数字平方", { num: {type: "number", description: "一个数字"} }, ({ num }) => num ** 2),
];

const messages: Message[] = [{ role: "user", content: "查询上海天气" }];

// Agent层的用法（推荐）
// 流式传输，思考/回复内容会逐token输出，工具调用会收集完模型的调用请求后一次性执行完
for await (const e of runAgent(model, messages, { tools, stream: true })) {
  console.log(e);
}
// 默认的非流式，done事件包含了本轮完整的reasoning/content/usage等信息
for await (const e of runAgent(model, messages, { tools })) {
  if (e.type === "done") console.log(e.content);
  else if (e.type === "error") console.log(e.message);
}

// LLM层的用法（Agent用的就是它们，stream/nonStream函数只对模型的响应事件做了转发）
// 流式传输，和runAgent + stream:true没啥区别
for await (const e of stream(model, messages, tools)) {
  console.log(e);
}
// 非流式，直接拿到最终结果
const result = await nonStream(model, messages, tools);
console.log(result.content, result.usage);

```

### 让打包器摇掉没用到的模块

#### 基于tsdown的后端项目

tsdown默认把`dependencies`外置，那样`@nickyzj2023/ai`根本不会进打包流程，也就没有摇树

需要显式把它打进产物：

```ts
// tsdown.config.ts
import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  deps: {
    // 始终把本项目打进产物
    // 旧版tsdown里这个字段叫`noExternal`
    alwaysBundle: [/^@nickyzj2023\/ai(\/|$)/],
  },
});
```

效果：只import`runAgent`时产物约3.9KB，只import`getWeather`时约1.1KB，没用到的函数都不在产物里

> 本项目依赖`@nickyzj2023/utils`（内部用undici）。它不在你的`dependencies`里时会被一并打进产物，体积会涨约2MB；介意的话把它也加进自己项目的依赖，它就会保持外置

#### 基于vite的前端项目

生产构建走Rollup，`build.rollupOptions.treeshake`默认开启，所以`vite.config.ts`不用为它做任何事，正常import即可

> 本项目通过`@nickyzj2023/utils`用到`undici`和Node内置模块，浏览器端直接跑不通。前端项目建议只复用它的类型，真实请求放到自己的后端转发

### 在终端里使用

```bash
# 首次使用：交互式配置BASE_URL / APIKEY / MODEL / ...
ai setup

# 启动对话
ai

# 直接开聊，本质是“ai->输入提示词->回车”的语法糖
ai 你好
```

配置保存在 `~/.@nickyzj2023/ai/config.json`，任意目录下执行`ai`都能读取到

终端里的`ai`还会把MCP工具列表缓存到同目录的`mcp-cache.json`：MCP配置没变时开聊直接读缓存，连服务器推迟到真正调用某个MCP工具时；配置变过（`ai setup`里改的）才会重新拉一遍工具并覆盖缓存。这份缓存只属于全局安装的CLI，在项目里`import loadMCPTools`的用法不读写它

## License

ISC
