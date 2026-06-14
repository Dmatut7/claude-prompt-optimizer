/**
 * run-eval.ts — 用 `claude -p` 对语料跑优化引擎,按清晰度评分卡汇总,产出报告。
 *
 *   node --experimental-strip-types eval/run-eval.ts [--limit N] [--ids a,b] [--model M] [--cwd DIR] [--dry]
 *
 * ⚠️ 每次会真实调用 claude -p(消耗用户套餐额度)。默认 --limit 2,最多别超过 8 / 轮。
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import {
  parseEngineOutput,
  totals,
  completeness,
  DIMENSIONS,
  MAX_TOTAL,
  type ParsedOutput,
} from "./score.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_PATH = join(ROOT, "engine", "optimize-prompt.md");
const CORPUS_DIR = join(ROOT, "eval", "corpus");
const REPORTS_DIR = join(ROOT, "eval", "reports");

const MAX_EVALS_PER_RUN = 8; // 铁律:别烧爆额度

type CorpusItem = { id: string; title: string; raw: string; tags?: string[]; notes?: string; cwd?: string };
type Args = { limit: number; ids: string[] | null; model: string | null; cwd: string | null; dry: boolean };

function parseArgs(argv: string[]): Args {
  const a: Args = { limit: 2, ids: null, model: null, cwd: null, dry: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--limit") a.limit = Math.max(1, parseInt(argv[++i] ?? "2", 10) || 2);
    else if (arg === "--ids") a.ids = (argv[++i] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (arg === "--model") a.model = argv[++i] ?? null;
    else if (arg === "--cwd") a.cwd = argv[++i] ?? null;
    else if (arg === "--dry") a.dry = true;
  }
  if (a.limit > MAX_EVALS_PER_RUN) {
    console.warn(`⚠️ limit ${a.limit} 超过单轮上限 ${MAX_EVALS_PER_RUN},已下调。`);
    a.limit = MAX_EVALS_PER_RUN;
  }
  return a;
}

function loadCorpus(): CorpusItem[] {
  return readdirSync(CORPUS_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(CORPUS_DIR, f), "utf8")) as CorpusItem);
}

function buildPrompt(engine: string, item: CorpusItem): string {
  const engineBody = engine.replace(/^<!--[\s\S]*?-->\s*/, "").trim();
  return [
    engineBody,
    "\n\n---\n\n## 待优化的原始需求\n",
    item.raw,
    "\n\n---\n",
    "请严格按上面第四节的标签格式输出优化结果。不要执行任务、不要修改任何文件,只输出标签块。",
  ].join("");
}

function runClaude(prompt: string, args: Args, cwd: string): Promise<{ ok: boolean; out: string; err: string }> {
  return new Promise((resolve) => {
    const cliArgs = ["-p", prompt];
    if (args.model) cliArgs.push("--model", args.model);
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
};

function renderReport(results: Result[], args: Args, stamp: string): string {
  const ok = results.filter((r) => r.ok && r.parsed?.scorecard);
  const avgBefore = ok.length ? ok.reduce((s, r) => s + r.before, 0) / ok.length : 0;
  const avgAfter = ok.length ? ok.reduce((s, r) => s + r.after, 0) / ok.length : 0;
  const avgComplete = results.length ? results.reduce((s, r) => s + r.completeness, 0) / results.length : 0;

  // 逐维度平均提升
  const dimAvg = DIMENSIONS.map(({ key, label }) => {
    const cards = ok.map((r) => r.parsed!.scorecard!.dimensions[key]);
    const b = cards.length ? cards.reduce((s, d) => s + d.before, 0) / cards.length : 0;
    const a = cards.length ? cards.reduce((s, d) => s + d.after, 0) / cards.length : 0;
    return { label, b, a };
  });

  const L: string[] = [];
  L.push(`# 评测报告 ${stamp}`);
  L.push("");
  L.push(`- 模型: \`${args.model ?? "默认"}\`  · 条目: ${results.length}  · 成功解析: ${ok.length}`);
  L.push(`- **平均清晰度: 原始 ${avgBefore.toFixed(1)}/${MAX_TOTAL} → 优化后 ${avgAfter.toFixed(1)}/${MAX_TOTAL}  (+${(avgAfter - avgBefore).toFixed(1)})**`);
  L.push(`- 输出完整度(四个内容标签齐全率): ${(avgComplete * 100).toFixed(0)}%`);
  L.push("");
  L.push("## 逐维度平均(before → after)");
  L.push("");
  L.push("| 维度 | before | after | Δ |");
  L.push("|---|---|---|---|");
  for (const d of dimAvg) {
    L.push(`| ${d.label} | ${d.b.toFixed(1)} | ${d.a.toFixed(1)} | +${(d.a - d.b).toFixed(1)} |`);
  }
  L.push("");
  L.push("## 逐条结果");
  L.push("");
  L.push("| id | before | after | Δ | 完整度 | 状态 |");
  L.push("|---|---|---|---|---|---|");
  for (const r of results) {
    const status = r.ok ? (r.parsed?.scorecard ? "✓" : `⚠ ${r.parsed?.scorecardError ?? "解析问题"}`) : `✗ ${r.error ?? "失败"}`;
    L.push(`| ${r.item.id} | ${r.before} | ${r.after} | +${r.after - r.before} | ${(r.completeness * 100).toFixed(0)}% | ${status} |`);
  }
  L.push("");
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
  }
  return L.join("\n") + "\n";
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const engine = readFileSync(ENGINE_PATH, "utf8");
  let corpus = loadCorpus();
  if (args.ids) corpus = corpus.filter((c) => args.ids!.includes(c.id));
  corpus = corpus.slice(0, args.limit);

  if (corpus.length === 0) {
    console.error("没有匹配的语料条目。");
    process.exit(1);
  }

  const stamp = isoStamp();
  console.log(`▶ 评测 ${corpus.length} 条 (limit=${args.limit}, model=${args.model ?? "默认"}, dry=${args.dry})`);

  const results: Result[] = [];
  for (const item of corpus) {
    const cwd = item.cwd ? join(ROOT, item.cwd) : args.cwd ?? ROOT;
    const prompt = buildPrompt(engine, item);
    process.stdout.write(`  • ${item.id} … `);
    if (args.dry) {
      console.log("(dry, 跳过调用)");
      results.push({ item, ok: true, parsed: null, before: 0, after: 0, completeness: 0, raw: "" });
      continue;
    }
    const { ok, out, err } = await runClaude(prompt, args, cwd);
    if (!ok) {
      console.log("✗ 失败");
      results.push({ item, ok: false, parsed: null, before: 0, after: 0, completeness: 0, error: err.slice(0, 300), raw: out });
      continue;
    }
    const parsed = parseEngineOutput(out);
    const t = parsed.scorecard ? totals(parsed.scorecard) : { before: 0, after: 0 };
    const comp = completeness(parsed);
    results.push({ item, ok: true, parsed, before: t.before, after: t.after, completeness: comp, raw: out });
    console.log(`✓ ${t.before}→${t.after} (完整度 ${(comp * 100).toFixed(0)}%)`);
  }

  mkdirSync(REPORTS_DIR, { recursive: true });
  const report = renderReport(results, args, stamp);
  const reportPath = join(REPORTS_DIR, `eval-${stamp}.md`);
  writeFileSync(reportPath, report, "utf8");
  writeFileSync(join(REPORTS_DIR, "latest.md"), report, "utf8");
  if (!args.dry) {
    writeFileSync(
      join(REPORTS_DIR, `eval-${stamp}.raw.json`),
      JSON.stringify(results.map((r) => ({ id: r.item.id, before: r.before, after: r.after, raw: r.raw })), null, 2),
      "utf8",
    );
  }

  const ok = results.filter((r) => r.ok && r.parsed?.scorecard);
  const avgAfter = ok.length ? ok.reduce((s, r) => s + r.after, 0) / ok.length : 0;
  const avgBefore = ok.length ? ok.reduce((s, r) => s + r.before, 0) / ok.length : 0;
  console.log(`\n✓ 报告: ${reportPath}`);
  console.log(`  平均: 原始 ${avgBefore.toFixed(1)} → 优化后 ${avgAfter.toFixed(1)} / ${MAX_TOTAL}`);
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
