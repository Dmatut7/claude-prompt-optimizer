/**
 * run-recall-real.ts — 真实大仓(Vendure)缺陷召回实验。生态臂,配合 round 31 的受控 fixture 臂。
 *
 * 前置:克隆 + 注入(见 apply-bugs.ts)。
 *   git clone --depth 1 https://github.com/vendure-ecommerce/vendure eval/.cache/vendure
 *   node --experimental-strip-types eval/recall-real/apply-bugs.ts
 * 跑实验:
 *   node --experimental-strip-types eval/recall-real/run-recall-real.ts [--runs N]
 *
 * 4 条件(raw-A/opt-A/raw-B/opt-B,均 scoped 到订单/支付子系统但对"怎么审"偏粗)× N 次独立样本,
 * 按 9 缺陷答案键判分,报召回均值/分布/逐缺陷命中率(按难度)/误报。可断点续跑。
 * ⚠️ 真实 claude -p:默认 2 + 4×N + 4×N;N=3 → 26 次。大仓审查较慢,给足超时。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "vendure");
const CACHE = join(ROOT, "eval", ".cache", "recall-real");
const SAFE = "\n\n(注意:只读代码、绝对不要修改任何文件;发现问题只用文字列出即可。)";
const TIMEOUT = 1_200_000; // 20 min/次:大仓彻底审查更慢

const ALL_IDS = Array.from({ length: 9 }, (_, i) => `R${i + 1}`);
const DIFFICULTY: Record<string, string> = {
  R1: "隐", R2: "隐", R3: "中", R4: "隐", R5: "隐", R6: "隐", R7: "中", R8: "中", R9: "中",
};

const RUNS = (() => {
  const i = process.argv.indexOf("--runs");
  return i >= 0 ? Math.max(1, parseInt(process.argv[i + 1]!, 10) || 3) : 3;
})();

function claude(prompt: string, cwd: string): string {
  const r = spawnSync("claude", ["-p", prompt], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: TIMEOUT });
  if (r.error) return `[ERROR]${String(r.error)}` + (r.stdout || "");
  return (r.stdout || "") + (r.stderr ? `\n[stderr]${r.stderr}` : "");
}
const nonEmpty = (s: string) => s.trim().length > 50 && !s.startsWith("[ERROR]");

function cachedOrRun(file: string, valid: (s: string) => boolean, run: () => string): string {
  if (existsSync(file)) {
    try { const s = readFileSync(file, "utf8"); if (valid(s)) { console.log(`  (复用 ${file.split("/").pop()})`); return s; } } catch { /* */ }
  }
  const out = run();
  writeFileSync(file, out);
  return out;
}
function stripComment(s: string): string { return s.replace(/^<!--[\s\S]*?-->\s*/, "").trim(); }
function parseJsonBlock(text: string): { found?: string[]; false_positives?: string[] } | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}
function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function sd(xs: number[]): number { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); }

type RunResult = { found: string[]; fps: string[]; ok: boolean };

function main(): void {
  if (!existsSync(REPO)) { console.error("✗ 先克隆并注入(见脚本头注释 / apply-bugs.ts)。"); process.exit(1); }
  mkdirSync(CACHE, { recursive: true });
  const engine = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));
  const groundTruth = readFileSync(join(ROOT, "eval", "recall-real", "ground-truth.md"), "utf8");
  // 复用通用判分提示,把"17 个 id(D1–D17)"换成本实验的 9 个 id(不动共享模板文件,避免干扰并行实验)
  const judgeTpl = stripComment(readFileSync(join(ROOT, "eval", "recall", "recall-judge.md"), "utf8"))
    .replace("全部 17 个 id(D1–D17)", "全部 9 个 id(R1–R9)");

  // scoped 到订单/支付子系统(缺陷都在此域内),但对"怎么审"偏粗——隔离出优化的"系统覆盖+扎根"价值
  const RAW_A = "帮我审查一下这个项目里订单和支付/退款相关的代码(packages/core/src/service 下的 order、payment、order-modifier、order-calculator、stock 等服务,以及 promotion 实体),看有没有 bug、安全或业务逻辑问题。";
  const RAW_B = "看看这个项目订单支付这块代码有没有什么问题。";

  const genOptimized = (raw: string, tag: string): string => {
    const gp = engine + "\n\n---\n\n## 待优化的原始需求\n" + raw + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
    const out = cachedOrRun(join(CACHE, `gen-${tag}.txt`), (s) => /<OPTIMIZED>/i.test(s), () => claude(gp, REPO));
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
    if (!j) j = parseJsonBlock(claude(jp, ROOT));
    if (!j) return { found: [], fps: [], ok: false };
    const found = (j.found ?? []).filter((d) => ALL_IDS.includes(d));
    return { found, fps: j.false_positives ?? [], ok: true };
  };

  const results: Record<string, RunResult[]> = {};
  for (const c of CONDITIONS) {
    results[c.key] = [];
    for (let i = 1; i <= RUNS; i++) {
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 执行(大仓,较慢)…`);
      const review = cachedOrRun(join(CACHE, `${c.key}-run${i}.txt`), nonEmpty, () => claude(c.request + SAFE, REPO));
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 判分…`);
      const gjson = cachedOrRun(join(CACHE, `${c.key}-grade${i}.json`), (s) => { const p = parseJsonBlock(s); return !!p && Array.isArray(p.found); },
        () => JSON.stringify(grade(review)));
      const g = parseJsonBlock(gjson) as RunResult | null;
      results[c.key]!.push(g && Array.isArray(g.found) ? { found: g.found, fps: g.fps ?? [], ok: true } : { found: [], fps: [], ok: false });
    }
  }

  const agg = (key: string) => {
    const valid = results[key]!.filter((r) => r.ok);
    const recalls = valid.map((r) => r.found.length);
    const fps = valid.map((r) => r.fps.length);
    return { n: valid.length, meanR: mean(recalls), sdR: sd(recalls), minR: Math.min(...recalls, 0), maxR: Math.max(...recalls, 0), meanFP: mean(fps) };
  };
  const hitFreq = (key: string, id: string) => results[key]!.filter((r) => r.ok && r.found.includes(id)).length;

  const T = ALL_IDS.length;
  const L: string[] = [];
  L.push(`# 真实大仓召回实验结果(run-recall-real · Vendure)`, ``);
  L.push(`靶:Vendure 订单/支付/退款/促销/库存,注入 **${T} 枚隐蔽缺陷** · 每条件 ${RUNS} 次独立样本`, ``);
  L.push(`## 条件汇总(召回 = 命中数 / ${T})`, ``);
  L.push(`| 条件 | 有效次 | 召回均值 | 召回% | 分布(min–max) | sd | 误报均值 |`);
  L.push(`|---|---|---|---|---|---|---|`);
  for (const c of CONDITIONS) { const a = agg(c.key); L.push(`| ${c.key} | ${a.n} | ${a.meanR.toFixed(2)}/${T} | ${((a.meanR / T) * 100).toFixed(0)}% | ${a.minR}–${a.maxR} | ${a.sdR.toFixed(2)} | ${a.meanFP.toFixed(2)} |`); }
  const aRA = agg("raw-A"), aOA = agg("opt-A"), aRB = agg("raw-B"), aOB = agg("opt-B");
  L.push(``, `## 主比较(A:scoped 中等模糊审查需求)`);
  L.push(`- 召回提升(opt-A − raw-A): **${(aOA.meanR - aRA.meanR >= 0 ? "+" : "")}${(aOA.meanR - aRA.meanR).toFixed(2)} 个/${T}**(opt ${aOA.meanR.toFixed(2)} vs raw ${aRA.meanR.toFixed(2)})`);
  L.push(`- 误报变化(opt-A − raw-A): ${(aOA.meanFP - aRA.meanFP >= 0 ? "+" : "")}${(aOA.meanFP - aRA.meanFP).toFixed(2)}`);
  L.push(``, `## 次比较(B:更模糊)`);
  L.push(`- 召回提升(opt-B − raw-B): **${(aOB.meanR - aRB.meanR >= 0 ? "+" : "")}${(aOB.meanR - aRB.meanR).toFixed(2)} 个/${T}**(opt ${aOB.meanR.toFixed(2)} vs raw ${aRB.meanR.toFixed(2)})`);
  L.push(``, `## 逐缺陷命中频率(命中次数 / 有效次;重点看「隐」类)`, ``);
  L.push(`| 缺陷 | 难度 | raw-A | opt-A | raw-B | opt-B |`);
  L.push(`|---|---|---|---|---|---|`);
  for (const id of ALL_IDS) L.push(`| ${id} | ${DIFFICULTY[id]} | ${hitFreq("raw-A", id)}/${aRA.n} | ${hitFreq("opt-A", id)}/${aOA.n} | ${hitFreq("raw-B", id)}/${aRB.n} | ${hitFreq("opt-B", id)}/${aOB.n} |`);
  const subtle = ALL_IDS.filter((id) => DIFFICULTY[id] === "隐");
  const subHits = (k: string) => subtle.reduce((s, id) => s + hitFreq(k, id), 0);
  L.push(``, `## 隐蔽型缺陷(${subtle.length} 枚:${subtle.join(",")})召回小计`);
  L.push(`- raw-A: ${subHits("raw-A")}/${subtle.length * aRA.n || 1} · opt-A: ${subHits("opt-A")}/${subtle.length * aOA.n || 1}`);
  L.push(`- raw-B: ${subHits("raw-B")}/${subtle.length * aRB.n || 1} · opt-B: ${subHits("opt-B")}/${subtle.length * aOB.n || 1}`);
  L.push(``, `> 诚实定论待据上表填写:优化对真实大仓召回/精确率到底有没有用、在什么条件下有用。`);

  const report = L.join("\n");
  writeFileSync(join(ROOT, "eval", "recall-real", "last-result.md"), report + "\n");
  console.log("\n" + report + `\n\n✓ 写入 eval/recall-real/last-result.md`);
}

main();
