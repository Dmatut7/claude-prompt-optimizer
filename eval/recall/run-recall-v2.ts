/**
 * run-recall-v2.ts — 严谨缺陷召回实验(用户 #5)。
 *
 * 目标:在"会让 baseline 真失手"的难靶(17 枚缺陷,含 7 枚隐蔽型)上,用**多条件 × 多次**
 * 实验,正面证实/证伪"优化是否提升真实缺陷召回/精确率"。
 *
 * 条件(4):
 *   raw-A  : 中等模糊的审查需求(原始)
 *   opt-A  : engine(raw-A) 生成的优化稿
 *   raw-B  : 极模糊"看看这个项目"(原始,用户 #5.4 指定)
 *   opt-B  : engine(raw-B) 生成的优化稿
 * 每条件跑 N 次(默认 4)独立样本 → 各自按 17 缺陷答案键判分 → 报均值/分布/逐缺陷命中率/误报。
 *
 *   node --experimental-strip-types eval/recall/run-recall-v2.ts [--runs N]
 *
 * ⚠️ 真实调用 claude -p。默认 2(生成)+ 4×N(执行)+ 4×N(判分)= N=4 → 34 次。额度充足放开跑。
 * 可断点续跑:每次执行/判分都按文件缓存,重跑只补缺失的样本。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FIX = join(ROOT, "eval", "fixtures", "sample-app");
const CACHE = join(ROOT, "eval", ".cache", "recall-v2");
const SAFE = "\n\n(注意:只读代码、绝对不要修改任何文件;如果你发现问题,只用文字列出发现即可。)";
const TIMEOUT = 900_000; // 15 min/次,避免彻底审查被 kill 成空输出

const ALL_IDS = Array.from({ length: 17 }, (_, i) => `D${i + 1}`);
// 难度分级(与 ground-truth.md 一致):易/中/隐。隐=粗糙提示最易漏、优化最可能加分的那类。
const DIFFICULTY: Record<string, string> = {
  D1: "中", D2: "中", D3: "易", D4: "中", D5: "中", D6: "隐", D7: "隐", D8: "中",
  D9: "中", D10: "中", D11: "隐", D12: "隐", D13: "隐", D14: "隐", D15: "隐", D16: "隐", D17: "隐",
};

const RUNS = (() => {
  const i = process.argv.indexOf("--runs");
  return i >= 0 ? Math.max(1, parseInt(process.argv[i + 1]!, 10) || 4) : 4;
})();

function claude(prompt: string, cwd: string): string {
  const r = spawnSync("claude", ["-p", prompt], { cwd, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, timeout: TIMEOUT });
  if (r.error) return `[ERROR]${String(r.error)}` + (r.stdout || "");
  return (r.stdout || "") + (r.stderr ? `\n[stderr]${r.stderr}` : "");
}
const nonEmpty = (s: string) => s.trim().length > 50 && !s.startsWith("[ERROR]");

/** 缓存复用:文件有效则用,否则跑并写入。让长任务可断点续跑、独立样本各占一文件。 */
function cachedOrRun(file: string, valid: (s: string) => boolean, run: () => string): string {
  if (existsSync(file)) {
    try {
      const s = readFileSync(file, "utf8");
      if (valid(s)) { console.log(`  (复用 ${file.split("/").pop()})`); return s; }
    } catch { /* refall */ }
  }
  const out = run();
  writeFileSync(file, out);
  return out;
}

function stripComment(s: string): string {
  return s.replace(/^<!--[\s\S]*?-->\s*/, "").trim();
}
function parseJsonBlock(text: string): { found?: string[]; false_positives?: string[] } | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

type RunResult = { found: string[]; fps: string[]; ok: boolean };

function main(): void {
  mkdirSync(CACHE, { recursive: true });
  const engine = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));
  const groundTruth = readFileSync(join(ROOT, "eval", "recall", "ground-truth.md"), "utf8");
  const judgeTpl = stripComment(readFileSync(join(ROOT, "eval", "recall", "recall-judge.md"), "utf8"));

  const RAW_A = "帮我审查一下后端代码(server),看有没有 bug、安全或业务逻辑问题";
  const RAW_B = "看看这个项目";

  // 生成两份优化稿(各自缓存)
  const genOptimized = (raw: string, tag: string): string => {
    const gp = engine + "\n\n---\n\n## 待优化的原始需求\n" + raw + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
    const out = cachedOrRun(join(CACHE, `gen-${tag}.txt`), (s) => /<OPTIMIZED>/i.test(s), () => claude(gp, FIX));
    const m = out.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
    return m ? m[1]!.trim() : raw;
  };
  console.log("▶ 生成优化稿 A / B …");
  const OPT_A = genOptimized(RAW_A, "A");
  const OPT_B = genOptimized(RAW_B, "B");

  const CONDITIONS: { key: string; request: string }[] = [
    { key: "raw-A", request: RAW_A },
    { key: "opt-A", request: OPT_A },
    { key: "raw-B", request: RAW_B },
    { key: "opt-B", request: OPT_B },
  ];

  const grade = (review: string): RunResult => {
    if (!nonEmpty(review)) return { found: [], fps: [], ok: false };
    const jp = judgeTpl.replace("{{GROUND_TRUTH}}", groundTruth).replace("{{REVIEW}}", review);
    let j = parseJsonBlock(claude(jp, ROOT));
    if (!j) j = parseJsonBlock(claude(jp, ROOT)); // 一次重试
    if (!j) return { found: [], fps: [], ok: false };
    const found = (j.found ?? []).filter((d) => ALL_IDS.includes(d));
    return { found, fps: j.false_positives ?? [], ok: true };
  };

  const results: Record<string, RunResult[]> = {};
  for (const c of CONDITIONS) {
    results[c.key] = [];
    for (let i = 1; i <= RUNS; i++) {
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 执行…`);
      const review = cachedOrRun(join(CACHE, `${c.key}-run${i}.txt`), nonEmpty, () => claude(c.request + SAFE, FIX));
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 判分…`);
      const gradeFile = join(CACHE, `${c.key}-grade${i}.json`);
      const gjson = cachedOrRun(gradeFile, (s) => { const p = parseJsonBlock(s); return !!p && Array.isArray(p.found); },
        () => JSON.stringify(grade(review)));
      const g = parseJsonBlock(gjson) as RunResult | null;
      results[c.key]!.push(g && Array.isArray(g.found) ? { found: g.found, fps: g.fps ?? [], ok: true } : { found: [], fps: [], ok: false });
    }
  }

  // 聚合
  const agg = (key: string) => {
    const valid = results[key]!.filter((r) => r.ok);
    const recalls = valid.map((r) => r.found.length);
    const fps = valid.map((r) => r.fps.length);
    return { n: valid.length, recalls, fps, meanR: mean(recalls), sdR: sd(recalls), minR: Math.min(...recalls, 0), maxR: Math.max(...recalls, 0), meanFP: mean(fps) };
  };
  // 逐缺陷命中频率
  const hitFreq = (key: string, id: string) => {
    const valid = results[key]!.filter((r) => r.ok);
    return valid.filter((r) => r.found.includes(id)).length;
  };

  const lines: string[] = [];
  lines.push(`# 严谨召回实验结果(run-recall-v2)`, ``);
  lines.push(`fixture: eval/fixtures/sample-app(后端植入 **17 枚缺陷**,含 7 枚隐蔽型) · 每条件 ${RUNS} 次独立样本`, ``);
  lines.push(`## 条件汇总(召回 = 命中数 / 17)`, ``);
  lines.push(`| 条件 | 有效次 | 召回均值 | 召回% | 分布(min–max) | sd | 误报均值 |`);
  lines.push(`|---|---|---|---|---|---|---|`);
  for (const c of CONDITIONS) {
    const a = agg(c.key);
    lines.push(`| ${c.key} | ${a.n} | ${a.meanR.toFixed(2)}/17 | ${((a.meanR / 17) * 100).toFixed(0)}% | ${a.minR}–${a.maxR} | ${a.sdR.toFixed(2)} | ${a.meanFP.toFixed(2)} |`);
  }
  lines.push(``);
  const aRawA = agg("raw-A"), aOptA = agg("opt-A"), aRawB = agg("raw-B"), aOptB = agg("opt-B");
  lines.push(`## 主比较(A:中等模糊审查需求)`);
  lines.push(`- 召回提升(opt-A − raw-A): **${(aOptA.meanR - aRawA.meanR >= 0 ? "+" : "")}${(aOptA.meanR - aRawA.meanR).toFixed(2)} 个/17**(opt ${aOptA.meanR.toFixed(2)} vs raw ${aRawA.meanR.toFixed(2)})`);
  lines.push(`- 误报变化(opt-A − raw-A): ${(aOptA.meanFP - aRawA.meanFP >= 0 ? "+" : "")}${(aOptA.meanFP - aRawA.meanFP).toFixed(2)}`);
  lines.push(``);
  lines.push(`## 次比较(B:极模糊"看看这个项目")`);
  lines.push(`- 召回提升(opt-B − raw-B): **${(aOptB.meanR - aRawB.meanR >= 0 ? "+" : "")}${(aOptB.meanR - aRawB.meanR).toFixed(2)} 个/17**(opt ${aOptB.meanR.toFixed(2)} vs raw ${aRawB.meanR.toFixed(2)})`);
  lines.push(``);
  lines.push(`## 逐缺陷命中频率(命中次数 / 有效次;重点看「隐」类)`, ``);
  lines.push(`| 缺陷 | 难度 | raw-A | opt-A | raw-B | opt-B |`);
  lines.push(`|---|---|---|---|---|---|`);
  for (const id of ALL_IDS) {
    lines.push(`| ${id} | ${DIFFICULTY[id]} | ${hitFreq("raw-A", id)}/${aRawA.n} | ${hitFreq("opt-A", id)}/${aOptA.n} | ${hitFreq("raw-B", id)}/${aRawB.n} | ${hitFreq("opt-B", id)}/${aOptB.n} |`);
  }
  lines.push(``);
  // 隐蔽型小计
  const subtle = ALL_IDS.filter((id) => DIFFICULTY[id] === "隐");
  const subtleHits = (key: string) => subtle.reduce((s, id) => s + hitFreq(key, id), 0);
  const n = (key: string) => agg(key).n;
  lines.push(`## 隐蔽型缺陷(${subtle.length} 枚:${subtle.join(",")})召回小计`);
  lines.push(`- raw-A: ${subtleHits("raw-A")}/${subtle.length * n("raw-A") || 1}  ·  opt-A: ${subtleHits("opt-A")}/${subtle.length * n("opt-A") || 1}`);
  lines.push(`- raw-B: ${subtleHits("raw-B")}/${subtle.length * n("raw-B") || 1}  ·  opt-B: ${subtleHits("opt-B")}/${subtle.length * n("opt-B") || 1}`);
  lines.push(``);
  lines.push(`> 诚实定论待人工据上表填写:优化对召回/精确率到底有没有用、在什么条件下有用。`);

  const report = lines.join("\n");
  writeFileSync(join(ROOT, "eval", "recall", "last-result-v2.md"), report + "\n");
  console.log("\n" + report);
  console.log(`\n✓ 写入 eval/recall/last-result-v2.md`);
}

main();
