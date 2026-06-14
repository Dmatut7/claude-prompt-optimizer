import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCommand } from "./build-command.ts";

const ENGINE = `<!--
  顶部构建说明注释,生成命令时应被剥掉。
-->
# 引擎正文
按标签输出 <OPTIMIZED> 等。`;

const TEMPLATE = `---
description: 测试命令
argument-hint: <需求>
---

# /优化

## 第 2 步
{{ENGINE}}

## 第 3 步
预览。`;

test("buildCommand 注入引擎并剥掉顶部注释", () => {
  const out = buildCommand(ENGINE, TEMPLATE);
  assert.ok(out.includes("# 引擎正文"));
  assert.ok(out.includes("<OPTIMIZED>"));
  assert.ok(!out.includes("顶部构建说明注释"), "引擎顶部 HTML 注释应被剥掉");
  assert.ok(!out.includes("{{ENGINE}}"), "占位符应被替换");
});

test("buildCommand 保留 frontmatter 并在其后插入自动生成提示", () => {
  const out = buildCommand(ENGINE, TEMPLATE);
  assert.ok(out.startsWith("---\n"), "应以 frontmatter 开头");
  const fmEnd = out.indexOf("\n---", 3);
  assert.ok(fmEnd > 0, "应有 frontmatter 结束分隔符");
  assert.ok(out.includes("自动生成"), "应包含自动生成提示");
  // 自动生成提示应在 frontmatter 之后,而不是污染 YAML 头
  assert.ok(out.indexOf("自动生成") > fmEnd, "提示不应出现在 frontmatter 内");
});

test("buildCommand 缺占位符时报错", () => {
  assert.throws(() => buildCommand(ENGINE, "# 没有占位符的模板"), /占位符/);
});
