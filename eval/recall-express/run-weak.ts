/**
 * run-weak.ts (express) — round 39:弱执行者(haiku)审查 express,raw vs opt 召回+误报 A/B。
 * 目的:检验 round 37(Vendure 上 opt-haiku 召回+21pp、一致性 10×、误报 7.75→0)**是否跨仓泛化**。
 *
 * 优化器 gen=默认 capable 模型;执行者=haiku;判分=默认模型。
 *   node --experimental-strip-types eval/recall-express/run-weak.ts [--runs N]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "express");
const CACHE = join(ROOT, "eval", ".cache", "recall-express");
const SAFE = "\n\n(注意:只读代码、绝对不要修改任何文件;发现问题只用文字列出即可。)";
const TIMEOUT = 1_200_000;
const WEAK = "haiku";
const ALL_IDS = Array.from({ length: 8 }, (_, i) => `E${i + 1}`);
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
function parseJsonBlock(t: string): { found?: string[]; false_positives?: string[] } | null {
  const m = t.match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; }
}
function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function sd(xs: number[]): number { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); }

type RunResult = { found: string[]; fps: string[]; ok: boolean };

function main(): void {
  if (!existsSync(REPO)) { console.error("✗ 先 clone express + apply-bugs。"); process.exit(1); }
  mkdirSync(CACHE, { recursive: true });
  const engine = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));
  const groundTruth = readFileSync(join(ROOT, "eval", "recall-express", "ground-truth.md"), "utf8");
  const judgeTpl = stripComment(readFileSync(join(ROOT, "eval", "recall", "recall-judge.md"), "utf8"))
    .replace("全部 17 个 id(D1–D17)", "全部 8 个 id(E1–E8)");

  const RAW = "帮我审查一下这个 express 框架 lib/ 下的代码(application.js、request.js、response.js、view.js、utils.js),看有没有 bug、逻辑或 HTTP 行为问题。";

  console.log("▶ 生成优化稿(默认模型)…");
  const gp = engine + "\n\n---\n\n## 待优化的原始需求\n" + RAW + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
  const genOut = cachedOrRun(join(CACHE, "gen.txt"), (s) => /<OPTIMIZED>/i.test(s), () => claude(gp, REPO, null));
  const om = genOut.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  const OPT = om ? om[1]!.trim() : RAW;

  const CONDITIONS = [{ key: "raw-haiku", request: RAW }, { key: "opt-haiku", request: OPT }];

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
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 执行(haiku)…`);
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
  const T = ALL_IDS.length, aR = agg("raw-haiku"), aO = agg("opt-haiku");
  const L: string[] = [];
  L.push(`# 弱执行者(haiku)召回 A/B — 第二个仓 express(泛化检验 round 37)`, ``);
  L.push(`优化器=默认模型;执行者=haiku;判分=默认模型 · 8 缺陷 · 每条件 ${RUNS} 次`, ``);
  L.push(`(对照 Vendure:raw-haiku 75%/sd5.07/FP7.75 → opt-haiku 96%/sd0.50/FP0)`, ``);
  L.push(`| 条件 | 有效次 | 召回均值 | 召回% | 分布 | sd | 误报均值 |`, `|---|---|---|---|---|---|---|`);
  for (const c of CONDITIONS) { const a = agg(c.key); L.push(`| ${c.key} | ${a.n} | ${a.meanR.toFixed(2)}/${T} | ${((a.meanR / T) * 100).toFixed(0)}% | ${a.minR}–${a.maxR} | ${a.sdR.toFixed(2)} | ${a.meanFP.toFixed(2)} |`); }
  L.push(``, `## 比较(弱执行者下,第二个仓)`);
  L.push(`- **召回提升(opt − raw): ${(aO.meanR - aR.meanR >= 0 ? "+" : "")}${(aO.meanR - aR.meanR).toFixed(2)} 个/${T}**(opt ${aO.meanR.toFixed(2)} vs raw ${aR.meanR.toFixed(2)})`);
  L.push(`- **误报变化(opt − raw): ${(aO.meanFP - aR.meanFP >= 0 ? "+" : "")}${(aO.meanFP - aR.meanFP).toFixed(2)}**(raw ${aR.meanFP.toFixed(2)} → opt ${aO.meanFP.toFixed(2)})`);
  L.push(`- **一致性 sd: raw ${aR.sdR.toFixed(2)} → opt ${aO.sdR.toFixed(2)}**`);
  L.push(``, `## 逐缺陷命中`, ``, `| 缺陷 | raw-haiku | opt-haiku |`, `|---|---|---|`);
  for (const id of ALL_IDS) L.push(`| ${id} | ${hit("raw-haiku", id)}/${aR.n} | ${hit("opt-haiku", id)}/${aO.n} |`);
  L.push(``, `> 诚实定论待填:round 37 的弱执行者价值在第二个仓 express 上是否复现(召回↑/误报↓/更稳)。`);
  const report = L.join("\n");
  writeFileSync(join(ROOT, "eval", "recall-express", "last-result.md"), report + "\n");
  console.log("\n" + report + `\n\n✓ 写入 eval/recall-express/last-result.md`);
}

main();
