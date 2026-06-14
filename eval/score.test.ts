import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseEngineOutput,
  parseScorecard,
  totals,
  completeness,
  MAX_TOTAL,
  DIMENSIONS,
} from "./score.ts";

const SAMPLE = `
<OPTIMIZED>
修改 src/auth/login.ts 中的 validateSession()...
</OPTIMIZED>

<SCORECARD>
{
  "dimensions": {
    "intent":             {"before": 2, "after": 5},
    "goal":               {"before": 1, "after": 5},
    "context_files":      {"before": 0, "after": 4},
    "scope":              {"before": 0, "after": 5},
    "constraints":        {"before": 1, "after": 4},
    "acceptance":         {"before": 0, "after": 5},
    "ambiguity_flagging": {"before": 0, "after": 5}
  }
}
</SCORECARD>

<CHANGES>
- 补了真实文件路径
</CHANGES>

<DECISIONS>
- ⚠️ 用哪种 session 存储?
</DECISIONS>

<ASSUMPTIONS>
- 无
</ASSUMPTIONS>
`;

test("parseEngineOutput 提取所有标签", () => {
  const p = parseEngineOutput(SAMPLE);
  assert.ok(p.optimized?.includes("validateSession"));
  assert.ok(p.changes?.includes("真实文件路径"));
  assert.ok(p.decisions?.includes("session 存储"));
  assert.ok(p.assumptions?.includes("无"));
  assert.equal(p.scorecardError, undefined);
  assert.ok(p.scorecard);
});

test("totals 汇总正确", () => {
  const p = parseEngineOutput(SAMPLE);
  const t = totals(p.scorecard!);
  assert.equal(t.before, 2 + 1 + 0 + 0 + 1 + 0 + 0);
  assert.equal(t.after, 5 + 5 + 4 + 5 + 4 + 5 + 5);
  assert.ok(t.after <= MAX_TOTAL);
});

test("completeness=1 当四个内容标签齐全", () => {
  assert.equal(completeness(parseEngineOutput(SAMPLE)), 1);
});

test("分数越界被 clamp 到 0..5", () => {
  const r = parseScorecard(
    `{"dimensions":{"intent":{"before":-3,"after":99},"goal":{"before":1,"after":2},` +
      `"context_files":{"before":0,"after":0},"scope":{"before":0,"after":0},` +
      `"constraints":{"before":0,"after":0},"acceptance":{"before":0,"after":0},` +
      `"ambiguity_flagging":{"before":0,"after":0}}}`,
  );
  assert.equal(r.card!.dimensions.intent.before, 0);
  assert.equal(r.card!.dimensions.intent.after, 5);
});

test("缺维度时报告 error 且补 0", () => {
  const r = parseScorecard(`{"dimensions":{"intent":{"before":1,"after":4}}}`);
  assert.ok(r.error?.includes("缺少维度"));
  assert.equal(r.card!.dimensions.goal.before, 0);
});

test("非法 JSON 返回 error 而非抛异常", () => {
  const r = parseScorecard("not json {");
  assert.equal(r.card, null);
  assert.ok(r.error?.includes("JSON 解析失败"));
});

test("缺 SCORECARD 标签时给出明确错误", () => {
  const p = parseEngineOutput("<OPTIMIZED>x</OPTIMIZED>");
  assert.equal(p.scorecard, null);
  assert.ok(p.scorecardError?.includes("未找到"));
  assert.ok(completeness(p) < 1);
});

test("评分卡含全部 7 个维度", () => {
  assert.equal(DIMENSIONS.length, 7);
});
