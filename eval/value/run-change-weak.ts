/**
 * run-change-weak.ts — round 38:把"弱执行者下优化有价值"从审查推广到**变更任务**(产品主用途)。
 *
 * round 37 证明:弱执行者(haiku)审查时,优化稿大幅提升召回/一致性/消除误报。
 * 但产品主用途是**改代码**。本测看变更任务上同样成立否:含糊变更请求 raw vs opt,执行者=haiku,
 * 出**实现方案**(不真改),用**确定性扎根校验**(checkGrounding)量方案引用的文件路径**有多少是真的**
 * (弱模型易幻觉不存在的文件;优化稿已注入真实路径,应让 haiku 扎根更高)。
 *
 *   node --experimental-strip-types eval/value/run-change-weak.ts [--runs N]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { checkGrounding } from "../../scripts/check-grounding.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "vendure");
const CACHE = join(ROOT, "eval", ".cache", "change-weak");
const WEAK = "haiku";
const NEUTRAL = "\n\n(只读代码、不要修改任何文件;给出实现方案:改哪些文件、怎么改,尽量给出具体文件路径。)";
const TIMEOUT = 1_200_000;
const RAW = "给这个项目加一个订单导出功能。";
const RUNS = (() => { const i = process.argv.indexOf("--runs"); return i >= 0 ? Math.max(1, parseInt(process.argv[i + 1]!, 10) || 4) : 4; })();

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
function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }

function main(): void {
  if (!existsSync(REPO)) { console.error("✗ 先 clone Vendure。"); process.exit(1); }
  mkdirSync(CACHE, { recursive: true });
  const engine = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));

  console.log("▶ 生成优化稿(默认 capable 模型)…");
  const gp = engine + "\n\n---\n\n## 待优化的原始需求\n" + RAW + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
  const genOut = cachedOrRun(join(CACHE, "gen.txt"), (s) => /<OPTIMIZED>/i.test(s), () => claude(gp, REPO, null));
  const om = genOut.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  const OPT = om ? om[1]!.trim() : RAW;

  const CONDITIONS = [{ key: "raw-haiku", request: RAW }, { key: "opt-haiku", request: OPT }];
  type R = { ratio: number; referenced: number; found: number; missing: number };
  const results: Record<string, R[]> = {};
  for (const c of CONDITIONS) {
    results[c.key] = [];
    for (let i = 1; i <= RUNS; i++) {
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 执行(haiku 出变更方案)…`);
      const plan = cachedOrRun(join(CACHE, `${c.key}-run${i}.txt`), nonEmpty, () => claude(c.request + NEUTRAL, REPO, WEAK));
      if (!nonEmpty(plan)) { results[c.key]!.push({ ratio: 0, referenced: 0, found: 0, missing: 0 }); continue; }
      const g = checkGrounding(REPO, plan);
      results[c.key]!.push({ ratio: g.ratio, referenced: g.referenced, found: g.found, missing: g.missing.length });
      console.log(`    扎根 ${g.found}/${g.referenced} (${(g.ratio * 100).toFixed(0)}%)  幻觉路径 ${g.missing.length}`);
    }
  }

  const agg = (key: string) => {
    const v = results[key]!;
    return { meanRatio: mean(v.map((r) => r.ratio)), meanRef: mean(v.map((r) => r.referenced)), meanFound: mean(v.map((r) => r.found)), meanMiss: mean(v.map((r) => r.missing)) };
  };
  const aR = agg("raw-haiku"), aO = agg("opt-haiku");
  const L: string[] = [];
  L.push(`# 弱执行者(haiku)变更任务扎根 A/B(run-change-weak)`, ``);
  L.push(`含糊变更请求"加订单导出功能";执行者=haiku;**确定性** checkGrounding 量方案引用路径真实率 · 每条件 ${RUNS} 次`, ``);
  L.push(`| 条件 | 扎根率(真/引用) | 平均引用路径 | 平均真实 | 平均幻觉路径 |`, `|---|---|---|---|---|`);
  L.push(`| raw-haiku | ${(aR.meanRatio * 100).toFixed(0)}% | ${aR.meanRef.toFixed(1)} | ${aR.meanFound.toFixed(1)} | ${aR.meanMiss.toFixed(1)} |`);
  L.push(`| opt-haiku | ${(aO.meanRatio * 100).toFixed(0)}% | ${aO.meanRef.toFixed(1)} | ${aO.meanFound.toFixed(1)} | ${aO.meanMiss.toFixed(1)} |`);
  L.push(``, `- **扎根率提升(opt − raw): ${((aO.meanRatio - aR.meanRatio) * 100).toFixed(0)}pp**`);
  L.push(`- **幻觉路径变化(opt − raw): ${(aO.meanMiss - aR.meanMiss).toFixed(1)}**`);
  L.push(``, `> 诚实定论待填:变更任务上,优化是否也让弱执行者更扎根、少幻觉(把 round 37 的审查结论推广到产品主用途)。`);
  const report = L.join("\n");
  writeFileSync(join(ROOT, "eval", "value", "last-change-weak.md"), report + "\n");
  console.log("\n" + report + `\n\n✓ 写入 eval/value/last-change-weak.md`);
}

main();
