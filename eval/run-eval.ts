/**
 * run-eval.ts — 用 `claude -p` 对语料跑优化引擎,按清晰度评分卡汇总,产出报告。
 *
 *   node --experimental-strip-types eval/run-eval.ts [--limit N] [--ids a,b] [--model M] [--cwd DIR] [--judge] [--dry]
 *
 * --judge  额外用一次独立 claude -p 评判优化结果(去自评偏置 + 核验扎根)。开启后每条 = 2 次调用。
 *
 * ⚠️ 每次会真实调用 claude -p(消耗用户套餐额度)。默认 --limit 2;总调用上限 8 / 轮(judge 模式下条数自动减半)。
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import {
  parseEngineOutput,
  parseJudgeOutput,
  totals,
  completeness,
  DIMENSIONS,
  MAX_TOTAL,
  type ParsedOutput,
  type Scorecard,
  type Grounding,
} from "./score.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_PATH = join(ROOT, "engine", "optimize-prompt.md");
const JUDGE_PATH = join(ROOT, "eval", "judge.md");
const RUBRIC_PATH = join(ROOT, "eval", "rubric.md");
const CORPUS_DIR = join(ROOT, "eval", "corpus");
const REPORTS_DIR = join(ROOT, "eval", "reports");

const MAX_CALLS_PER_RUN = 40; // 防失控的合理上限(全量语料 10 条 + 裁判 = 20 次,留足余量)
const MAX_CONCURRENCY = 6;

type CorpusItem = { id: string; title: string; raw: string; tags?: string[]; notes?: string; cwd?: string };
type Args = { limit: number; ids: string[] | null; model: string | null; cwd: string | null; judge: boolean; dry: boolean; concurrency: number };

function parseArgs(argv: string[]): Args {
  // 默认跑全量语料(limit 很大,后面按上限/语料数收敛);judge 仍 opt-in。
  const a: Args = { limit: 999, ids: null, model: null, cwd: null, judge: false, dry: false, concurrency: 1 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--limit") a.limit = Math.max(1, parseInt(argv[++i] ?? "999", 10) || 999);
    else if (arg === "--ids") a.ids = (argv[++i] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (arg === "--model") a.model = argv[++i] ?? null;
    else if (arg === "--cwd") a.cwd = argv[++i] ?? null;
    else if (arg === "--judge") a.judge = true;
    else if (arg === "--concurrency") a.concurrency = Math.min(MAX_CONCURRENCY, Math.max(1, parseInt(argv[++i] ?? "1", 10) || 1));
    else if (arg === "--dry") a.dry = true;
  }
  // judge 模式每条 2 次调用,故条数上限相应减半(防失控)。
  const callsPerItem = a.judge ? 2 : 1;
  const maxItems = Math.floor(MAX_CALLS_PER_RUN / callsPerItem);
  if (a.limit > maxItems) a.limit = maxItems; // 静默收敛到上限(默认 999 即"全量但不失控")
  return a;
}

/** 有界并发:同时最多 n 个任务,保持结果顺序。 */
async function mapPool<T, R>(items: T[], n: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i]!, i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, n), items.length) }, worker));
  return results;
}

function loadCorpus(): CorpusItem[] {
  return readdirSync(CORPUS_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(CORPUS_DIR, f), "utf8")) as CorpusItem);
}

function stripComment(s: string): string {
  return s.replace(/^<!--[\s\S]*?-->\s*/, "").trim();
}

function buildPrompt(engine: string, item: CorpusItem): string {
  return [
    stripComment(engine),
    "\n\n---\n\n## 待优化的原始需求\n",
    item.raw,
    "\n\n---\n",
    "请严格按上面第四节的标签格式输出优化结果。不要执行任务、不要修改任何文件,只输出标签块。",
  ].join("");
}

function buildJudgePrompt(judgeTpl: string, rubric: string, raw: string, optimized: string): string {
  return stripComment(judgeTpl)
    .replace("{{RUBRIC}}", stripComment(rubric))
    .replace("{{RAW}}", raw)
    .replace("{{OPTIMIZED}}", optimized);
}

function runClaude(prompt: string, model: string | null, cwd: string): Promise<{ ok: boolean; out: string; err: string }> {
  return new Promise((resolve) => {
    const cliArgs = ["-p", prompt];
    if (model) cliArgs.push("--model", model);
    const child = spawn("claude", cliArgs, { cwd });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      err += "\n[超时 240s 被终止]";
    }, 240_000);
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ ok: false, out, err: err + String(e) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, out, err });
    });
  });
}

type Result = {
  item: CorpusItem;
  ok: boolean;
  parsed: ParsedOutput | null;
  before: number;
  after: number;
  completeness: number;
  error?: string;
  raw: string;
  // judge
  judgeScorecard?: Scorecard | null;
  judgeBefore?: number;
  judgeAfter?: number;
  grounding?: Grounding | null;
  judgeNotes?: string | null;
  judgeError?: string;
  judgeRaw?: string;
};

function avg(xs: number[]): number {
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;
}

function renderReport(results: Result[], args: Args, stamp: string): string {
  const ok = results.filter((r) => r.ok && r.parsed?.scorecard);
  const avgBefore = avg(ok.map((r) => r.before));
  const avgAfter = avg(ok.map((r) => r.after));
  const avgComplete = avg(results.map((r) => r.completeness));

  const judged = ok.filter((r) => r.judgeScorecard);
  const hasJudge = judged.length > 0;
  const jAvgAfter = avg(judged.map((r) => r.judgeAfter ?? 0));
  const jAvgBefore = avg(judged.map((r) => r.judgeBefore ?? 0));
  const grounded = judged.filter((r) => r.grounding);
  const totalRef = grounded.reduce((s, r) => s + (r.grounding!.referenced || 0), 0);
  const totalReal = grounded.reduce((s, r) => s + (r.grounding!.verifiedReal || 0), 0);
  const fabricated = grounded.flatMap((r) => r.grounding!.fabricated.map((f) => `${r.item.id}: ${f}`));

  // 逐维度平均(自评;有裁判则并列裁判)
  const dimAvg = DIMENSIONS.map(({ key, label }) => ({
    label,
    b: avg(ok.map((r) => r.parsed!.scorecard!.dimensions[key].before)),
    a: avg(ok.map((r) => r.parsed!.scorecard!.dimensions[key].after)),
    jb: avg(judged.map((r) => r.judgeScorecard!.dimensions[key].before)),
    ja: avg(judged.map((r) => r.judgeScorecard!.dimensions[key].after)),
  }));

  const L: string[] = [];
  L.push(`# 评测报告 ${stamp}`);
  L.push("");
  L.push(`- 模型: \`${args.model ?? "默认"}\`  · 条目: ${results.length}  · 成功解析: ${ok.length}  · 裁判: ${hasJudge ? `开(${judged.length})` : "关"}`);
  L.push(`- **自评清晰度: 原始 ${avgBefore.toFixed(1)}/${MAX_TOTAL} → 优化后 ${avgAfter.toFixed(1)}/${MAX_TOTAL}  (+${(avgAfter - avgBefore).toFixed(1)})**`);
  if (hasJudge) {
    L.push(`- **裁判清晰度(权威): 原始 ${jAvgBefore.toFixed(1)}/${MAX_TOTAL} → 优化后 ${jAvgAfter.toFixed(1)}/${MAX_TOTAL}  (+${(jAvgAfter - jAvgBefore).toFixed(1)})**`);
    L.push(`- 自评 vs 裁判(优化后)差: ${(avgAfter - jAvgAfter).toFixed(1)}（正=自评偏乐观）`);
    const groundPct = totalRef ? ((totalReal / totalRef) * 100).toFixed(0) : "—";
    L.push(`- 扎根真实性: 引用 ${totalRef} 处,核验真实 ${totalReal} 处 (${groundPct}%);编造 ${fabricated.length} 处${fabricated.length ? " ⚠️" : ""}`);
  }
  L.push(`- 输出完整度(四个内容标签齐全率): ${(avgComplete * 100).toFixed(0)}%`);
  L.push("");

  L.push("## 逐维度平均(before → after)");
  L.push("");
  if (hasJudge) {
    L.push("| 维度 | 自评 b→a | 裁判 b→a |");
    L.push("|---|---|---|");
    for (const d of dimAvg) L.push(`| ${d.label} | ${d.b.toFixed(1)}→${d.a.toFixed(1)} | ${d.jb.toFixed(1)}→**${d.ja.toFixed(1)}** |`);
  } else {
    L.push("| 维度 | before | after | Δ |");
    L.push("|---|---|---|---|");
    for (const d of dimAvg) L.push(`| ${d.label} | ${d.b.toFixed(1)} | ${d.a.toFixed(1)} | +${(d.a - d.b).toFixed(1)} |`);
  }
  L.push("");

  L.push("## 逐条结果");
  L.push("");
  if (hasJudge) {
    L.push("| id | 自评 after | 裁判 after | 扎根(真/引) | 完整度 | 状态 |");
    L.push("|---|---|---|---|---|---|");
    for (const r of results) {
      const status = r.ok ? (r.parsed?.scorecard ? "✓" : `⚠ ${r.parsed?.scorecardError ?? "解析问题"}`) : `✗ ${r.error ?? "失败"}`;
      const g = r.grounding ? `${r.grounding.verifiedReal}/${r.grounding.referenced}${r.grounding.fabricated.length ? " ⚠️" : ""}` : (r.judgeError ? "裁判失败" : "—");
      L.push(`| ${r.item.id} | ${r.after} | ${r.judgeAfter ?? "—"} | ${g} | ${(r.completeness * 100).toFixed(0)}% | ${status} |`);
    }
  } else {
    L.push("| id | before | after | Δ | 完整度 | 状态 |");
    L.push("|---|---|---|---|---|---|");
    for (const r of results) {
      const status = r.ok ? (r.parsed?.scorecard ? "✓" : `⚠ ${r.parsed?.scorecardError ?? "解析问题"}`) : `✗ ${r.error ?? "失败"}`;
      L.push(`| ${r.item.id} | ${r.before} | ${r.after} | +${r.after - r.before} | ${(r.completeness * 100).toFixed(0)}% | ${status} |`);
    }
  }
  L.push("");

  if (fabricated.length) {
    L.push("## ⚠️ 检出编造引用");
    L.push("");
    for (const f of fabricated) L.push(`- ${f}`);
    L.push("");
  }

  L.push("## 逐条优化样本(节选)");
  for (const r of results) {
    L.push("");
    L.push(`### ${r.item.id} — 原始:「${r.item.raw}」`);
    if (!r.ok) {
      L.push(`> ✗ 调用失败:${r.error ?? ""}`);
      continue;
    }
    if (r.parsed?.optimized) {
      L.push("**优化后提示:**");
      L.push("");
      L.push("```");
      L.push(r.parsed.optimized.slice(0, 1200));
      L.push("```");
    }
    if (r.parsed?.decisions && r.parsed.decisions !== "无") {
      L.push(`**⚠️ 待拍板:** ${r.parsed.decisions.replace(/\n/g, " ")}`.slice(0, 400));
    }
    if (r.judgeNotes) {
      L.push(`**🧑‍⚖️ 裁判:** ${r.judgeNotes.replace(/\n/g, " ")}`.slice(0, 500));
    }
  }
  return L.join("\n") + "\n";
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const engine = readFileSync(ENGINE_PATH, "utf8");
  const judgeTpl = args.judge ? readFileSync(JUDGE_PATH, "utf8") : "";
  const rubric = args.judge ? readFileSync(RUBRIC_PATH, "utf8") : "";
  let corpus = loadCorpus();
  if (args.ids) corpus = corpus.filter((c) => args.ids!.includes(c.id));
  corpus = corpus.slice(0, args.limit);

  if (corpus.length === 0) {
    console.error("没有匹配的语料条目。");
    process.exit(1);
  }

  const stamp = isoStamp();
  const estCalls = args.dry ? 0 : corpus.length * (args.judge ? 2 : 1);
  console.log(`▶ 评测 ${corpus.length} 条 (judge=${args.judge}, 并发=${args.concurrency}, 预计 claude -p ≈ ${estCalls} 次, dry=${args.dry})`);

  const evalItem = async (item: CorpusItem): Promise<Result> => {
    const cwd = item.cwd ? join(ROOT, item.cwd) : args.cwd ?? ROOT;
    if (args.dry) {
      console.log(`  • ${item.id} (dry, 跳过)`);
      return { item, ok: true, parsed: null, before: 0, after: 0, completeness: 0, raw: "" };
    }
    const { ok, out, err } = await runClaude(buildPrompt(engine, item), args.model, cwd);
    if (!ok) {
      console.log(`  • ${item.id} ✗ 优化失败`);
      return { item, ok: false, parsed: null, before: 0, after: 0, completeness: 0, error: err.slice(0, 300), raw: out };
    }
    const parsed = parseEngineOutput(out);
    const t = parsed.scorecard ? totals(parsed.scorecard) : { before: 0, after: 0 };
    const comp = completeness(parsed);
    const result: Result = { item, ok: true, parsed, before: t.before, after: t.after, completeness: comp, raw: out };

    if (args.judge && parsed.optimized) {
      // 把优化器的完整产出(优化后提示 + 需用户拍板项 + 假设)都给裁判看——
      // 否则裁判看不到 <DECISIONS> 里成形的 A/B 决策,会低估 ambiguity_flagging。
      const fullOutput = [
        parsed.optimized,
        parsed.decisions ? `\n\n## 需用户拍板项(DECISIONS)\n${parsed.decisions}` : "",
        parsed.assumptions ? `\n\n## 假设 / 代码库探查发现(ASSUMPTIONS)\n${parsed.assumptions}` : "",
      ].join("");
      const jr = await runClaude(buildJudgePrompt(judgeTpl, rubric, item.raw, fullOutput), args.model, cwd);
      if (!jr.ok) {
        result.judgeError = jr.err.slice(0, 200);
      } else {
        const jo = parseJudgeOutput(jr.out);
        result.judgeScorecard = jo.scorecard;
        result.judgeError = jo.scorecardError;
        result.grounding = jo.grounding;
        result.judgeNotes = jo.notes;
        result.judgeRaw = jr.out;
        if (jo.scorecard) {
          const jt = totals(jo.scorecard);
          result.judgeBefore = jt.before;
          result.judgeAfter = jt.after;
        }
      }
    }
    const judgeStr = args.judge ? ` | 裁判 ${result.judgeAfter ?? "✗"}${result.grounding ? ` 扎根${result.grounding.verifiedReal}/${result.grounding.referenced}` : ""}` : "";
    console.log(`  • ${item.id} ✓ 自评 ${t.before}→${t.after} (完整度 ${(comp * 100).toFixed(0)}%)${judgeStr}`);
    return result;
  };

  const results = await mapPool(corpus, args.concurrency, evalItem);

  mkdirSync(REPORTS_DIR, { recursive: true });
  const report = renderReport(results, args, stamp);
  const reportPath = join(REPORTS_DIR, `eval-${stamp}.md`);
  writeFileSync(reportPath, report, "utf8");
  if (!args.dry) {
    writeFileSync(join(REPORTS_DIR, "latest.md"), report, "utf8");
    writeFileSync(
      join(REPORTS_DIR, `eval-${stamp}.raw.json`),
      JSON.stringify(
        results.map((r) => ({ id: r.item.id, before: r.before, after: r.after, judgeAfter: r.judgeAfter, grounding: r.grounding, raw: r.raw, judgeRaw: r.judgeRaw })),
        null,
        2,
      ),
      "utf8",
    );
  }

  const ok = results.filter((r) => r.ok && r.parsed?.scorecard);
  console.log(`\n✓ 报告: ${reportPath}`);
  console.log(`  自评平均: 原始 ${avg(ok.map((r) => r.before)).toFixed(1)} → 优化后 ${avg(ok.map((r) => r.after)).toFixed(1)} / ${MAX_TOTAL}`);
  const judged = ok.filter((r) => r.judgeScorecard);
  if (judged.length) {
    console.log(`  裁判平均(权威): 原始 ${avg(judged.map((r) => r.judgeBefore ?? 0)).toFixed(1)} → 优化后 ${avg(judged.map((r) => r.judgeAfter ?? 0)).toFixed(1)} / ${MAX_TOTAL}`);
  }
}

function isoStamp(): string {
  // 文件名安全的本地时间戳 YYYYMMDD-HHMMSS
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
