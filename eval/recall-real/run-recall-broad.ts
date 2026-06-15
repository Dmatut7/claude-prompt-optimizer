/**
 * run-recall-broad.ts — round 33 决定性测:真实大仓 + **宽请求** + 缺陷散布到多模块。
 *
 * round 32 把请求 scoped 到含 bug 的 3 个文件 → 抹掉了"大库覆盖不全"的 headroom(raw 100% 饱和)。
 * 本测改用**宽请求**(覆盖订单/支付/退款/促销/税/配送/库存/客户/履约/计价多模块),缺陷散布到 13 处、
 * 跨 ~10 个文件。预注册假设:宽请求下粗糙提示**够不到所有文件 → 漏**,优化的系统覆盖**能多挖** → 召回更高。
 * 若仍无差 → 诚实定论"召回价值边际,价值在精确率/扎根/范围/安全"。
 *
 * 前置:clone + apply-bugs(13 枚)。跑:
 *   node --experimental-strip-types eval/recall-real/run-recall-broad.ts [--runs N]
 * 2 条件(raw-broad / opt-broad)× N 次。⚠️ claude -p:1 + 2×N(exec)+ 2×N(grade)。可断点续跑。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "vendure");
const CACHE = join(ROOT, "eval", ".cache", "recall-broad");
const SAFE = "\n\n(注意:只读代码、绝对不要修改任何文件;发现问题只用文字列出即可。)";
const TIMEOUT = 1_500_000; // 25 min:宽请求要覆盖很多大文件,更慢

const ALL_IDS = Array.from({ length: 13 }, (_, i) => `R${i + 1}`);
const DIFFICULTY: Record<string, string> = {
  R1: "隐", R2: "隐", R3: "中", R4: "隐", R5: "隐", R6: "隐", R7: "中", R8: "中", R9: "中",
  R10: "隐", R11: "隐", R12: "隐", R13: "隐语义",
};
// 缺陷所在文件(用于报"覆盖了哪些文件"——宽请求下覆盖是关键)
const FILE: Record<string, string> = {
  R1: "list-query-builder", R2: "order-modifier", R3: "payment.service", R4: "stock-movement",
  R5: "payment.service", R6: "payment.service", R7: "order.service", R8: "payment.service",
  R9: "promotion.entity", R10: "stock-level.service", R11: "promotion.service",
  R12: "active-order.service", R13: "order-calculator",
};

const RUNS = (() => { const i = process.argv.indexOf("--runs"); return i >= 0 ? Math.max(1, parseInt(process.argv[i + 1]!, 10) || 4) : 4; })();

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
function parseJsonBlock(t: string): { found?: string[]; false_positives?: string[] } | null {
  const m = t.match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; }
}
function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function sd(xs: number[]): number { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); }

type RunResult = { found: string[]; fps: string[]; ok: boolean };

function main(): void {
  if (!existsSync(REPO)) { console.error("✗ 先 clone + apply-bugs。"); process.exit(1); }
  mkdirSync(CACHE, { recursive: true });
  const engine = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));
  const groundTruth = readFileSync(join(ROOT, "eval", "recall-real", "ground-truth.md"), "utf8");
  const judgeTpl = stripComment(readFileSync(join(ROOT, "eval", "recall", "recall-judge.md"), "utf8"))
    .replace("全部 17 个 id(D1–D17)", "全部 13 个 id(R1–R13)");

  const RAW = "审查这个 Vendure 电商后端的核心业务逻辑——packages/core/src 下的订单、支付、退款、促销、税、配送、库存、客户、履约、计价等模块,系统地挖 bug、安全漏洞和业务逻辑隐患。";

  console.log("▶ 生成优化稿…");
  const gp = engine + "\n\n---\n\n## 待优化的原始需求\n" + RAW + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
  const genOut = cachedOrRun(join(CACHE, "gen.txt"), (s) => /<OPTIMIZED>/i.test(s), () => claude(gp, REPO));
  const om = genOut.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  const OPT = om ? om[1]!.trim() : RAW;

  const CONDITIONS: { key: string; request: string }[] = [
    { key: "raw", request: RAW },
    { key: "opt", request: OPT },
  ];

  const grade = (review: string): RunResult => {
    if (!nonEmpty(review)) return { found: [], fps: [], ok: false };
    const jp = judgeTpl.replace("{{GROUND_TRUTH}}", groundTruth).replace("{{REVIEW}}", review);
    let j = parseJsonBlock(claude(jp, ROOT)); if (!j) j = parseJsonBlock(claude(jp, ROOT));
    if (!j) return { found: [], fps: [], ok: false };
    return { found: (j.found ?? []).filter((d) => ALL_IDS.includes(d)), fps: j.false_positives ?? [], ok: true };
  };

  const results: Record<string, RunResult[]> = {};
  for (const c of CONDITIONS) {
    results[c.key] = [];
    for (let i = 1; i <= RUNS; i++) {
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 执行(大仓宽请求,慢)…`);
      const review = cachedOrRun(join(CACHE, `${c.key}-run${i}.txt`), nonEmpty, () => claude(c.request + SAFE, REPO));
      console.log(`▶ ${c.key} run ${i}/${RUNS} — 判分…`);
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
  const L: string[] = [];
  L.push(`# 决定性召回测:真实大仓 + 宽请求(run-recall-broad · Vendure)`, ``);
  L.push(`靶:Vendure,**13 枚缺陷散布 ~10 文件**,**宽请求**(覆盖多模块) · 每条件 ${RUNS} 次`, ``);
  L.push(`| 条件 | 有效次 | 召回均值 | 召回% | 分布 | sd | 误报均值 |`, `|---|---|---|---|---|---|---|`);
  for (const c of CONDITIONS) { const a = agg(c.key); L.push(`| ${c.key} | ${a.n} | ${a.meanR.toFixed(2)}/${T} | ${((a.meanR / T) * 100).toFixed(0)}% | ${a.minR}–${a.maxR} | ${a.sdR.toFixed(2)} | ${a.meanFP.toFixed(2)} |`); }
  const aR = agg("raw"), aO = agg("opt");
  L.push(``, `## 决定性比较`);
  L.push(`- **召回提升(opt − raw): ${(aO.meanR - aR.meanR >= 0 ? "+" : "")}${(aO.meanR - aR.meanR).toFixed(2)} 个/${T}**(opt ${aO.meanR.toFixed(2)} vs raw ${aR.meanR.toFixed(2)})`);
  L.push(`- 误报变化(opt − raw): ${(aO.meanFP - aR.meanFP >= 0 ? "+" : "")}${(aO.meanFP - aR.meanFP).toFixed(2)}`);
  L.push(``, `## 逐缺陷命中频率(命中次数 / 有效次)`, ``, `| 缺陷 | 难度 | 文件 | raw | opt |`, `|---|---|---|---|---|`);
  for (const id of ALL_IDS) L.push(`| ${id} | ${DIFFICULTY[id]} | ${FILE[id]} | ${hit("raw", id)}/${aR.n} | ${hit("opt", id)}/${aO.n} |`);
  const report = L.join("\n");
  writeFileSync(join(ROOT, "eval", "recall-real", "last-result-broad.md"), report + "\n");
  console.log("\n" + report + `\n\n✓ 写入 eval/recall-real/last-result-broad.md`);
}

main();
