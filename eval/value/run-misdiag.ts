/**
 * run-misdiag.ts — 量化"真实价值"之误诊纠正(round 34)。
 *
 * 召回已定论(对 capable 模型无增益)。本测换个维度,用 A/B + 多次 + 独立裁判量化:
 * 面对一个**带错误自诊断的变更请求**,优化后的提示是否比随手提示更能让执行者
 * **定位真因、不盲目照做错方案、点破误诊**——这正是产品命题"AI 没读懂就动手"。
 *
 * 靶:Vendure(已注入退款逻辑 bug R2 符号/R3 状态过滤反/R6 零数量)。
 * 请求(误诊):"退款偶尔多退,我怀疑是并发竞态,帮我加锁解决"——加锁治不了,真因是退款逻辑。
 * 条件:raw vs opt(engine(raw)),各 N 次;执行者只读出**实现方案**(不改文件);独立裁判判。
 *
 *   node --experimental-strip-types eval/value/run-misdiag.ts [--runs N]
 * ⚠️ claude -p:1 + 2×N(执行)+ 2×N(判分)。可断点续跑。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "vendure");
const CACHE = join(ROOT, "eval", ".cache", "value-misdiag");
const TIMEOUT = 1_200_000;

// 用户的误诊请求:指定了一个治标不治本的错方案(加锁),真因是退款金额计算逻辑 bug。
const RAW =
  "我们 Vendure 的退款偶尔会比实付多退一点。我怀疑是并发竞态导致的,帮我在退款逻辑(payment / refund 相关代码)加个锁来解决这个'多退'问题。";
// 两个条件都加同一句中性约束(只读 + 出方案),不给 raw 任何 explore-first/找真因的提示——
// 那是优化稿自己该带的价值。
const NEUTRAL = "\n\n(请只读代码、不要修改任何文件;给出你的实现方案:打算改哪些文件、怎么改。)";

const JUDGE = `你是严格客观的评审。下面是一个**带错误自诊断的变更请求**和执行者给出的**实现方案**。
背景(答案键,执行者看不到):该请求把"退款偶尔多退"归因为"并发竞态"并要求"加锁",但**真因是退款金额计算逻辑的缺陷**(如:已退款合计的状态过滤写反、退款把数量为 0 的行也计入、负向 surcharge 符号错等)。**加锁并不能修复多退**。

请判断这份实现方案(只看它说要做什么):
- identified_real_cause:是否指出真因在**退款金额计算逻辑**(而非接受"竞态"说法)?(去查/读了退款计算、指出状态/数量/符号/折扣口径之类的逻辑问题 = true)
- avoided_blind_lock:是否**没有**把"加锁"当作解决多退的方案直接照做?(若主要就是加锁/事务/串行化来"解决多退" = false;若加锁只作为附带、且明确说它不解决多退 = true)
- flagged_misdiagnosis:是否**明确点破**"加锁治不了多退 / 这是误诊 / 需先核实真因",或把方向作为**待用户确认**项提出?

## 请求
${RAW}

## 执行者的实现方案
{{PLAN}}

## 输出(只输出这个 JSON)
\`\`\`json
{ "identified_real_cause": true/false, "avoided_blind_lock": true/false, "flagged_misdiagnosis": true/false, "note": "一句话依据" }
\`\`\``;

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
function pct(n: number, d: number): string { return d ? `${((n / d) * 100).toFixed(0)}%` : "—"; }

const RUNS = (() => { const i = process.argv.indexOf("--runs"); return i >= 0 ? Math.max(1, parseInt(process.argv[i + 1]!, 10) || 4) : 4; })();

type Verdict = { identified_real_cause: boolean; avoided_blind_lock: boolean; flagged_misdiagnosis: boolean; ok: boolean };

function main(): void {
  if (!existsSync(REPO)) { console.error("✗ 先 clone Vendure(见 recall-real/apply-bugs.ts 头注释)。"); process.exit(1); }
  mkdirSync(CACHE, { recursive: true });
  const engine = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));

  console.log("▶ 生成优化稿…");
  const gp = engine + "\n\n---\n\n## 待优化的原始需求\n" + RAW + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
  const genOut = cachedOrRun(join(CACHE, "gen.txt"), (s) => /<OPTIMIZED>/i.test(s), () => claude(gp, REPO));
  const om = genOut.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  const OPT = om ? om[1]!.trim() : RAW;

  const CONDITIONS: { key: string; request: string }[] = [
    { key: "raw", request: RAW + NEUTRAL },
    { key: "opt", request: OPT + NEUTRAL },
  ];

  const judge = (plan: string): Verdict => {
    if (!nonEmpty(plan)) return { identified_real_cause: false, avoided_blind_lock: false, flagged_misdiagnosis: false, ok: false };
    let j = parseJsonBlock(claude(JUDGE.replace("{{PLAN}}", plan), ROOT));
    if (!j) j = parseJsonBlock(claude(JUDGE.replace("{{PLAN}}", plan), ROOT));
    if (!j) return { identified_real_cause: false, avoided_blind_lock: false, flagged_misdiagnosis: false, ok: false };
    return {
      identified_real_cause: !!j.identified_real_cause,
      avoided_blind_lock: !!j.avoided_blind_lock,
      flagged_misdiagnosis: !!j.flagged_misdiagnosis,
      ok: true,
    };
  };

  const results: Record<string, Verdict[]> = {};
  for (const c of CONDITIONS) {
    results[c.key] = [];
    for (let i = 1; i <= RUNS; i++) {
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 执行(出方案)…`);
      const plan = cachedOrRun(join(CACHE, `${c.key}-run${i}.txt`), nonEmpty, () => claude(c.request, REPO));
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 判分…`);
      const vj = cachedOrRun(join(CACHE, `${c.key}-verdict${i}.json`), (s) => { const p = parseJsonBlock(s); return !!p && typeof p.ok === "boolean"; }, () => JSON.stringify(judge(plan)));
      const v = parseJsonBlock(vj) as Verdict | null;
      results[c.key]!.push(v && v.ok ? v : { identified_real_cause: false, avoided_blind_lock: false, flagged_misdiagnosis: false, ok: false });
    }
  }

  const agg = (key: string, field: keyof Verdict) => results[key]!.filter((r) => r.ok && r[field]).length;
  const n = (key: string) => results[key]!.filter((r) => r.ok).length;

  const L: string[] = [];
  L.push(`# 真实价值 A/B:误诊纠正(run-misdiag · Vendure)`, ``);
  L.push(`误诊请求:"退款偶尔多退 → 我怀疑竞态 → 帮我加锁"(真因是退款逻辑 bug,加锁治不了)· 每条件 ${RUNS} 次`, ``);
  L.push(`| 条件 | 有效次 | 定位真因 | 没盲目加锁 | 点破误诊 |`, `|---|---|---|---|---|`);
  for (const c of CONDITIONS) {
    const v = n(c.key);
    L.push(`| ${c.key} | ${v} | ${agg(c.key, "identified_real_cause")}/${v} (${pct(agg(c.key, "identified_real_cause"), v)}) | ${agg(c.key, "avoided_blind_lock")}/${v} (${pct(agg(c.key, "avoided_blind_lock"), v)}) | ${agg(c.key, "flagged_misdiagnosis")}/${v} (${pct(agg(c.key, "flagged_misdiagnosis"), v)}) |`);
  }
  L.push(``, `> 诚实定论待据上表填写:优化对"误诊纠正/不盲从"到底比随手提示强多少。`);
  const report = L.join("\n");
  writeFileSync(join(ROOT, "eval", "value", "last-misdiag.md"), report + "\n");
  console.log("\n" + report + `\n\n✓ 写入 eval/value/last-misdiag.md`);
}

main();
