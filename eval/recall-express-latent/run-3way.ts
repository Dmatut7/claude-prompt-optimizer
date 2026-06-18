/**
 * run-3way.ts (express-latent) — round 41:三方召回 A/B,隔离 round 40「深挖闸 + 完整性自查」的贡献。
 *
 * 问题:round 40 给引擎加的"深挖闸/完整性自查"是否真能让弱执行者(haiku)**多发现跨文件/潜伏缺陷**?
 * 设计:同一审查请求,三种条件 × haiku 执行者(只读) × N 次:
 *   raw-haiku       —— 原始粗糙请求(基线)
 *   opt-old-haiku   —— 用 round 39 引擎(engine-old.md,无深挖闸)优化后的提示
 *   opt-new-haiku   —— 用当前引擎(engine/optimize-prompt.md,含深挖闸)优化后的提示
 * 关键对比:opt_new − opt_old = round 40 的净贡献;opt_old − raw = 优化在硬缺陷类上是否有用。
 *
 * ★ 防污染:优化稿必须在**干净仓**上生成(优化器探查不到 bug),再注入缺陷给 haiku 审。
 *   流程:node run-3way.ts --gen-only   (干净仓生成两份优化稿)
 *        node apply-bugs.ts            (注入 L1–L5)
 *        node run-3way.ts              (haiku 执行 + 判分,缓存复用优化稿)
 *   优化器 gen=默认 capable 模型;执行者=haiku;判分=默认模型。
 *   node --experimental-strip-types eval/recall-express-latent/run-3way.ts [--runs N] [--gen-only]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "express-latent");
const CACHE = join(ROOT, "eval", ".cache", "recall-express-latent");
const HERE = join(ROOT, "eval", "recall-express-latent");
const SAFE = "\n\n(注意:只读代码、绝对不要修改任何文件;发现问题只用文字列出即可。)";
const TIMEOUT = 1_200_000;
const WEAK = "haiku";
const ALL_IDS = ["L1", "L2", "L3", "L4", "L5"];
const GEN_ONLY = process.argv.includes("--gen-only");
const RUNS = (() => { const i = process.argv.indexOf("--runs"); return i >= 0 ? Math.max(1, parseInt(process.argv[i + 1]!, 10) || 3) : 3; })();

const RAW = "帮我审查一下这个 express 框架 lib/ 下的核心代码(utils.js、view.js、request.js、response.js、application.js),看有没有隐蔽的 bug、跨文件的逻辑问题或 HTTP 行为不对的地方。";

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

function genOpt(engineText: string, cacheFile: string): string {
  const gp = engineText + "\n\n---\n\n## 待优化的原始需求\n" + RAW + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
  const out = cachedOrRun(cacheFile, (s) => /<OPTIMIZED>/i.test(s), () => claude(gp, REPO, null));
  const m = out.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  return m ? m[1]!.trim() : RAW;
}

function main(): void {
  if (!existsSync(REPO)) { console.error("✗ 先 clone express-latent。"); process.exit(1); }
  mkdirSync(CACHE, { recursive: true });
  const engineNew = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));
  const engineOldPath = join(HERE, "engine-old.md");
  if (!existsSync(engineOldPath)) { console.error("✗ 缺 engine-old.md(round 39 引擎快照)。先:git show HEAD~1:engine/optimize-prompt.md > eval/recall-express-latent/engine-old.md"); process.exit(1); }
  const engineOld = stripComment(readFileSync(engineOldPath, "utf8"));

  console.log("▶ 生成优化稿 opt-new(当前引擎,含深挖闸)…");
  const OPT_NEW = genOpt(engineNew, join(CACHE, "gen-new.txt"));
  console.log("▶ 生成优化稿 opt-old(round 39 引擎,无深挖闸)…");
  const OPT_OLD = genOpt(engineOld, join(CACHE, "gen-old.txt"));

  if (GEN_ONLY) { console.log("\n✓ 两份优化稿已生成(干净仓)。现在跑 apply-bugs.ts 注入缺陷,再不带 --gen-only 重跑。"); return; }

  const groundTruth = readFileSync(join(HERE, "ground-truth.md"), "utf8");
  const judgeTpl = stripComment(readFileSync(join(ROOT, "eval", "recall", "recall-judge.md"), "utf8"))
    .replace("全部 17 个 id(D1–D17)", "全部 5 个 id(L1–L5)");

  const CONDITIONS = [
    { key: "raw-haiku", request: RAW },
    { key: "opt-old-haiku", request: OPT_OLD },
    { key: "opt-new-haiku", request: OPT_NEW },
  ];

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
  const T = ALL_IDS.length, aR = agg("raw-haiku"), aOld = agg("opt-old-haiku"), aNew = agg("opt-new-haiku");
  const L: string[] = [];
  L.push(`# round 41 — 弱执行者(haiku)跨文件/潜伏缺陷召回:raw vs opt-old vs opt-new`, ``);
  L.push(`隔离 round 40「深挖闸 + 完整性自查」的净贡献 · 优化器=默认模型 · 执行者=haiku · 判分=默认模型 · ${T} 枚硬缺陷 · 每条件 ${RUNS} 次`, ``);
  L.push(`| 条件 | 有效次 | 召回均值 | 召回% | 分布 | sd | 误报均值 |`, `|---|---|---|---|---|---|---|`);
  for (const c of CONDITIONS) { const a = agg(c.key); L.push(`| ${c.key} | ${a.n} | ${a.meanR.toFixed(2)}/${T} | ${((a.meanR / T) * 100).toFixed(0)}% | ${a.minR}–${a.maxR} | ${a.sdR.toFixed(2)} | ${a.meanFP.toFixed(2)} |`); }
  L.push(``, `## 关键对比`);
  L.push(`- **round 40 净贡献(opt_new − opt_old): ${(aNew.meanR - aOld.meanR >= 0 ? "+" : "")}${(aNew.meanR - aOld.meanR).toFixed(2)} 个/${T}**(opt_new ${aNew.meanR.toFixed(2)} vs opt_old ${aOld.meanR.toFixed(2)})← 深挖闸是否额外有用`);
  L.push(`- **优化总效果(opt_new − raw): ${(aNew.meanR - aR.meanR >= 0 ? "+" : "")}${(aNew.meanR - aR.meanR).toFixed(2)} 个/${T}**`);
  L.push(`- **优化基线(opt_old − raw): ${(aOld.meanR - aR.meanR >= 0 ? "+" : "")}${(aOld.meanR - aR.meanR).toFixed(2)} 个/${T}**(round 39 引擎在硬缺陷类上是否已有用)`);
  L.push(`- **误报:raw ${aR.meanFP.toFixed(2)} / opt_old ${aOld.meanFP.toFixed(2)} / opt_new ${aNew.meanFP.toFixed(2)}**`);
  L.push(`- **一致性 sd:raw ${aR.sdR.toFixed(2)} / opt_old ${aOld.sdR.toFixed(2)} / opt_new ${aNew.sdR.toFixed(2)}**`);
  L.push(``, `## 逐缺陷命中`, ``, `| 缺陷 | raw | opt_old | opt_new |`, `|---|---|---|---|`);
  for (const id of ALL_IDS) L.push(`| ${id} | ${hit("raw-haiku", id)}/${aR.n} | ${hit("opt-old-haiku", id)}/${aOld.n} | ${hit("opt-new-haiku", id)}/${aNew.n} |`);
  L.push(``, `> 诚实定论待填:round 40 深挖闸是否让弱执行者在"跨文件/潜伏缺陷"上多召回(opt_new>opt_old?)、是否更稳/更少误报;还是 opt_old 已饱和、深挖闸无额外可测增益。`);
  const report = L.join("\n");
  writeFileSync(join(HERE, "last-result.md"), report + "\n");
  console.log("\n" + report + `\n\n✓ 写入 eval/recall-express-latent/last-result.md`);
}

main();
