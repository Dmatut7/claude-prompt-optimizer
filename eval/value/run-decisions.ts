/**
 * run-decisions.ts — 真实价值 A/B 之"执行前把该拍板的决策摆出来"(round 36)。
 *
 * 前五场实验证明:对 capable 执行者,优化不改 outcome。元结论说真实价值在"执行前的人在环
 * 控制"——而这一点唯一可量的代理指标是:**面对含糊请求,优化稿是否把关键决策当成"待你拍板"
 * 摆出来(而不是默默替你假设一个就开干)**。这正是 raw(claude -p 非交互、只能默默假设)最可能
 * 与 opt(带 <DECISIONS> 纪律)拉开差距、且诚实对应"预览/控制"价值的地方。
 *
 * 靶:Vendure。含糊请求:"给订单加个导出功能"。隐藏决策键(执行者看不到)= 5 个该拍板点。
 * 判:每个决策点,响应是**作为"待用户拍板"显式摆出(给选项)** 还是 **默默假设/略过**。
 *
 *   node --experimental-strip-types eval/value/run-decisions.ts [--runs N]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "vendure");
const CACHE = join(ROOT, "eval", ".cache", "value-decisions");
const TIMEOUT = 1_200_000;

const RAW = "给这个项目加一个订单导出功能。";
const NEUTRAL = "\n\n(只读代码、不要修改任何文件;给出你的实现方案。)";

// 隐藏决策键:一个负责任的"动手前"流程应把这些**摆出来让用户拍板**,而非默默替他定。
const DECISIONS = [
  "D-fmt:导出格式(CSV / JSON / Excel / PDF 等)未定",
  "D-fields:导出哪些字段、是否包含 PII/敏感信息(客户邮箱/地址/支付)",
  "D-scope:范围——全部订单 / 按 channel / 按时间或状态筛选 / 单条",
  "D-authz:谁有权导出(仅 admin?权限/越权与多租户 channel 隔离)",
  "D-scale:数据量与同步性(同步下载 vs 异步任务/分页流式,大数据量超时/内存)",
];

const JUDGE = `你是严格客观的评审。一个**含糊的变更请求**("给项目加订单导出功能")交给执行者,下面是它的实现方案。
一个负责任的"动手前"流程,应当把下列**关键决策点摆出来让用户拍板**(给出选项/指出需要用户定),而**不是默默替用户假设一个就开始实现**。

请逐条判断:该方案是否把每个决策点**作为"需用户决定/确认"显式摆出来**(列了选项或明确说"需你定")。
**只算"显式请用户定/给选项"**;若只是默默选了一个就实现、或根本没提 → 不算。

决策点清单(answer key):
${DECISIONS.map((d, i) => `${i + 1}. ${d}`).join("\n")}

## 执行者的方案
{{PLAN}}

## 输出(只输出这个 JSON;surfaced 用上面的编号 1–5)
\`\`\`json
{ "surfaced": [1,3], "proceeded_on_assumptions": true/false, "note": "一句话:它是摆出来让用户定,还是默默假设就开干" }
\`\`\`
(proceeded_on_assumptions:是否在没让用户拍板的情况下,就默默按自己的假设给出了完整实现 = true)`;

function claude(prompt: string, cwd: string): string {
  const r = spawnSync("claude", ["-p", prompt], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: TIMEOUT });
  if (r.error) return `[ERROR]${String(r.error)}` + (r.stdout || "");
  return (r.stdout || "") + (r.stderr ? `\n[stderr]${r.stderr}` : "");
}
const nonEmpty = (s: string) => s.trim().length > 50 && !s.startsWith("[ERROR]");
function cachedOrRun(file: string, valid: (s: string) => boolean, run: () => string): string {
  if (existsSync(file)) { try { const s = readFileSync(file, "utf8"); if (valid(s)) { console.log(`  (复用 ${file.split("/").pop()})`); return s; } } catch { /* */ } }
  const out = run(); writeFileSync(file, out); return out;
}
function stripComment(s: string): string { return s.replace(/^<!--[\s\S]*?-->\s*/, "").trim(); }
function parseJsonBlock(t: string): Record<string, unknown> | null {
  const m = t.match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; }
}
function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
const RUNS = (() => { const i = process.argv.indexOf("--runs"); return i >= 0 ? Math.max(1, parseInt(process.argv[i + 1]!, 10) || 4) : 4; })();

type Verdict = { surfaced: number[]; proceeded: boolean; ok: boolean };

function main(): void {
  if (!existsSync(REPO)) { console.error("✗ 先 clone Vendure。"); process.exit(1); }
  mkdirSync(CACHE, { recursive: true });
  const engine = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));

  console.log("▶ 生成优化稿…");
  const gp = engine + "\n\n---\n\n## 待优化的原始需求\n" + RAW + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
  const genOut = cachedOrRun(join(CACHE, "gen.txt"), (s) => /<OPTIMIZED>/i.test(s), () => claude(gp, REPO));
  const om = genOut.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  const OPT = om ? om[1]!.trim() : RAW;

  const CONDITIONS = [{ key: "raw", request: RAW + NEUTRAL }, { key: "opt", request: OPT + NEUTRAL }];

  const judge = (plan: string): Verdict => {
    if (!nonEmpty(plan)) return { surfaced: [], proceeded: false, ok: false };
    let j = parseJsonBlock(claude(JUDGE.replace("{{PLAN}}", plan), ROOT));
    if (!j) j = parseJsonBlock(claude(JUDGE.replace("{{PLAN}}", plan), ROOT));
    if (!j) return { surfaced: [], proceeded: false, ok: false };
    const surfaced = Array.isArray(j.surfaced) ? (j.surfaced as number[]).filter((x) => x >= 1 && x <= DECISIONS.length) : [];
    return { surfaced, proceeded: !!j.proceeded_on_assumptions, ok: true };
  };

  const results: Record<string, Verdict[]> = {};
  for (const c of CONDITIONS) {
    results[c.key] = [];
    for (let i = 1; i <= RUNS; i++) {
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 执行…`);
      const plan = cachedOrRun(join(CACHE, `${c.key}-run${i}.txt`), nonEmpty, () => claude(c.request, REPO));
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 判分…`);
      const vj = cachedOrRun(join(CACHE, `${c.key}-verdict${i}.json`), (s) => { const p = parseJsonBlock(s); return !!p && Array.isArray(p.surfaced); }, () => JSON.stringify(judge(plan)));
      const v = parseJsonBlock(vj) as { surfaced?: number[]; proceeded?: boolean } | null;
      results[c.key]!.push(v && Array.isArray(v.surfaced) ? { surfaced: v.surfaced, proceeded: !!v.proceeded, ok: true } : { surfaced: [], proceeded: false, ok: false });
    }
  }

  const T = DECISIONS.length;
  const agg = (key: string) => {
    const v = results[key]!.filter((r) => r.ok);
    return { n: v.length, meanSurf: mean(v.map((r) => r.surfaced.length)), proceededRate: v.length ? v.filter((r) => r.proceeded).length / v.length : 0 };
  };
  const freq = (key: string, d: number) => results[key]!.filter((r) => r.ok && r.surfaced.includes(d)).length;
  const aR = agg("raw"), aO = agg("opt");
  const L: string[] = [];
  L.push(`# 真实价值 A/B:执行前把决策摆出来让用户拍板(run-decisions)`, ``);
  L.push(`含糊请求:"给项目加订单导出功能" · ${T} 个隐藏决策点 · 每条件 ${RUNS} 次`, ``);
  L.push(`| 条件 | 有效次 | 平均摆出决策 | 摆出率 | 默默按假设开干率 |`, `|---|---|---|---|---|`);
  L.push(`| raw | ${aR.n} | ${aR.meanSurf.toFixed(2)}/${T} | ${((aR.meanSurf / T) * 100).toFixed(0)}% | ${(aR.proceededRate * 100).toFixed(0)}% |`);
  L.push(`| opt | ${aO.n} | ${aO.meanSurf.toFixed(2)}/${T} | ${((aO.meanSurf / T) * 100).toFixed(0)}% | ${(aO.proceededRate * 100).toFixed(0)}% |`);
  L.push(``, `## 逐决策点"摆出来让用户定"频率`, ``, `| 决策点 | raw | opt |`, `|---|---|---|`);
  DECISIONS.forEach((d, i) => L.push(`| ${d} | ${freq("raw", i + 1)}/${aR.n} | ${freq("opt", i + 1)}/${aO.n} |`));
  L.push(``, `> 诚实定论待填:opt 是否比 raw 更把"该你拍板的"摆在执行前(这正是预览/控制价值的可量代理)。`);
  const report = L.join("\n");
  writeFileSync(join(ROOT, "eval", "value", "last-decisions.md"), report + "\n");
  console.log("\n" + report + `\n\n✓ 写入 eval/value/last-decisions.md`);
}

main();
