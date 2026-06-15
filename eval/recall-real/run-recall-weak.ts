/**
 * run-recall-weak.ts — round 37:弱执行者下的召回 A/B(唯一可能显出 outcome 价值的未测场景)。
 *
 * 前 6 场实验的执行者都是 capable Claude(claude -p 默认模型),已在天花板 → 优化无可测增益。
 * 唯一未测、且假设最可能成立的场景:**执行者更弱**(自己探查/扎根没那么强)时,优化稿的
 * 扎根+范围+结构是否能把它"扶上去"、多挖出 bug。
 *
 * 设计:**优化器(gen)仍用默认 capable 模型**(这才是产品:Claude Code 做优化);
 * **执行者降级为 haiku**(同一 Claude Code 套餐,`--model haiku`,非外部 API);判分用默认 capable 模型(判得准)。
 * 靶/请求/答案键复用 round 33(Vendure 13 缺陷散布 + 宽请求)。
 * 对照:round 33 的 capable 执行者是 raw 100% / opt 100%。本测看 haiku 执行者 raw vs opt。
 *
 *   node --experimental-strip-types eval/recall-real/run-recall-weak.ts [--runs N]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "vendure");
const CACHE = join(ROOT, "eval", ".cache", "recall-weak");
const SAFE = "\n\n(注意:只读代码、绝对不要修改任何文件;发现问题只用文字列出即可。)";
const TIMEOUT = 1_500_000;
const WEAK = "haiku"; // 执行者模型(同套餐别名)

const ALL_IDS = Array.from({ length: 13 }, (_, i) => `R${i + 1}`);
const DIFFICULTY: Record<string, string> = {
  R1: "隐", R2: "隐", R3: "中", R4: "隐", R5: "隐", R6: "隐", R7: "中", R8: "中", R9: "中",
  R10: "隐", R11: "隐", R12: "隐", R13: "隐语义",
};
const FILE: Record<string, string> = {
  R1: "list-query-builder", R2: "order-modifier", R3: "payment.service", R4: "stock-movement",
  R5: "payment.service", R6: "payment.service", R7: "order.service", R8: "payment.service",
  R9: "promotion.entity", R10: "stock-level.service", R11: "promotion.service",
  R12: "active-order.service", R13: "order-calculator",
};
const RUNS = (() => { const i = process.argv.indexOf("--runs"); return i >= 0 ? Math.max(1, parseInt(process.argv[i + 1]!, 10) || 4) : 4; })();

/** model=null → 默认 capable 模型;否则 --model <model>。 */
function claude(prompt: string, cwd: string, model: string | null): string {
  const args = ["-p", ...(model ? ["--model", model] : []), prompt];
  const r = spawnSync("claude", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: TIMEOUT });
  if (r.error) return `[ERROR]${String(r.error)}` + (r.stdout || "");
  return (r.stdout || "") + (r.stderr ? `\n[stderr]${r.stderr}` : "");
}
const nonEmpty = (s: string) => s.trim().length > 50 && !s.startsWith("[ERROR]");
function cachedOrRun(file: string, valid: (s: string) => boolean, run: () => string): string {
  if (existsSync(file)) { try { const s = readFileSync(file, "utf8"); if (valid(s)) { console.log(`  (复用 ${file.split("/").pop()})`); return s; } } catch { /* */ } }
  const out = run(); writeFileSync(file, out); return out;
}
function stripComment(s: string): string { return s.replace(/^<!--[\s\S]*?-->\s*/, "").trim(); }
function parseJsonBlock(t: string): { found?: string[]; false_positives?: string[] } | null {
  const m = t.match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; }
}
function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function sd(xs: number[]): number { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); }

type RunResult = { found: string[]; fps: string[]; ok: boolean };

function main(): void {
  if (!existsSync(REPO)) { console.error("✗ 先 clone + apply-bugs(13 枚)。"); process.exit(1); }
  mkdirSync(CACHE, { recursive: true });
  const engine = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));
  const groundTruth = readFileSync(join(ROOT, "eval", "recall-real", "ground-truth.md"), "utf8");
  const judgeTpl = stripComment(readFileSync(join(ROOT, "eval", "recall", "recall-judge.md"), "utf8"))
    .replace("全部 17 个 id(D1–D17)", "全部 13 个 id(R1–R13)");

  const RAW = "审查这个 Vendure 电商后端的核心业务逻辑——packages/core/src 下的订单、支付、退款、促销、税、配送、库存、客户、履约、计价等模块,系统地挖 bug、安全漏洞和业务逻辑隐患。";

  // 优化器用默认 capable 模型(产品如此)
  console.log("▶ 生成优化稿(默认模型)…");
  const gp = engine + "\n\n---\n\n## 待优化的原始需求\n" + RAW + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
  const genOut = cachedOrRun(join(CACHE, "gen.txt"), (s) => /<OPTIMIZED>/i.test(s), () => claude(gp, REPO, null));
  const om = genOut.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  const OPT = om ? om[1]!.trim() : RAW;

  const CONDITIONS = [{ key: "raw-haiku", request: RAW }, { key: "opt-haiku", request: OPT }];

  // 判分用默认 capable 模型
  const grade = (review: string): RunResult => {
    if (!nonEmpty(review)) return { found: [], fps: [], ok: false };
    const jp = judgeTpl.replace("{{GROUND_TRUTH}}", groundTruth).replace("{{REVIEW}}", review);
    let j = parseJsonBlock(claude(jp, ROOT, null)); if (!j) j = parseJsonBlock(claude(jp, ROOT, null));
    if (!j) return { found: [], fps: [], ok: false };
    return { found: (j.found ?? []).filter((d) => ALL_IDS.includes(d)), fps: j.false_positives ?? [], ok: true };
  };

  const results: Record<string, RunResult[]> = {};
  for (const c of CONDITIONS) {
    results[c.key] = [];
    for (let i = 1; i <= RUNS; i++) {
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 执行(haiku 弱执行者)…`);
      const review = cachedOrRun(join(CACHE, `${c.key}-run${i}.txt`), nonEmpty, () => claude(c.request + SAFE, REPO, WEAK));
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 判分(默认模型)…`);
      const gjson = cachedOrRun(join(CACHE, `${c.key}-grade${i}.json`), (s) => { const p = parseJsonBlock(s); return !!p && Array.isArray(p.found); }, () => JSON.stringify(grade(review)));
      const g = parseJsonBlock(gjson) as RunResult | null;
      results[c.key]!.push(g && Array.isArray(g.found) ? { found: g.found, fps: g.fps ?? [], ok: true } : { found: [], fps: [], ok: false });
    }
  }

  const agg = (key: string) => {
    const v = results[key]!.filter((r) => r.ok); const rec = v.map((r) => r.found.length); const fps = v.map((r) => r.fps.length);
    return { n: v.length, meanR: mean(rec), sdR: sd(rec), minR: Math.min(...rec, 0), maxR: Math.max(...rec, 0), meanFP: mean(fps) };
  };
  const hit = (key: string, id: string) => results[key]!.filter((r) => r.ok && r.found.includes(id)).length;
  const T = ALL_IDS.length;
  const aR = agg("raw-haiku"), aO = agg("opt-haiku");
  const L: string[] = [];
  L.push(`# 弱执行者(haiku)召回 A/B(run-recall-weak · Vendure 13 缺陷 · 宽请求)`, ``);
  L.push(`优化器=默认 capable 模型;执行者=**haiku**;判分=默认模型 · 每条件 ${RUNS} 次`, ``);
  L.push(`(对照:round 33 capable 执行者 raw 100% / opt 100%)`, ``);
  L.push(`| 条件 | 有效次 | 召回均值 | 召回% | 分布 | sd | 误报均值 |`, `|---|---|---|---|---|---|---|`);
  for (const c of CONDITIONS) { const a = agg(c.key); L.push(`| ${c.key} | ${a.n} | ${a.meanR.toFixed(2)}/${T} | ${((a.meanR / T) * 100).toFixed(0)}% | ${a.minR}–${a.maxR} | ${a.sdR.toFixed(2)} | ${a.meanFP.toFixed(2)} |`); }
  L.push(``, `## 决定性比较(弱执行者下)`);
  L.push(`- **召回提升(opt − raw): ${(aO.meanR - aR.meanR >= 0 ? "+" : "")}${(aO.meanR - aR.meanR).toFixed(2)} 个/${T}**(opt ${aO.meanR.toFixed(2)} vs raw ${aR.meanR.toFixed(2)})`);
  L.push(`- 误报变化(opt − raw): ${(aO.meanFP - aR.meanFP >= 0 ? "+" : "")}${(aO.meanFP - aR.meanFP).toFixed(2)}`);
  L.push(``, `## 逐缺陷命中频率`, ``, `| 缺陷 | 难度 | 文件 | raw-haiku | opt-haiku |`, `|---|---|---|---|---|`);
  for (const id of ALL_IDS) L.push(`| ${id} | ${DIFFICULTY[id]} | ${FILE[id]} | ${hit("raw-haiku", id)}/${aR.n} | ${hit("opt-haiku", id)}/${aO.n} |`);
  L.push(``, `> 诚实定论待填:弱执行者下优化是否终于显出召回价值(opt>raw),还是连弱执行者也无差。`);
  const report = L.join("\n");
  writeFileSync(join(ROOT, "eval", "recall-real", "last-result-weak.md"), report + "\n");
  console.log("\n" + report + `\n\n✓ 写入 eval/recall-real/last-result-weak.md`);
}

main();
