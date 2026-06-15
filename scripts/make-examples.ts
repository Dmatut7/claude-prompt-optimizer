/**
 * make-examples.ts — 从真实评测产物生成 docs/EXAMPLES.md。
 *
 *   node --experimental-strip-types scripts/make-examples.ts [id1 id2 ...]
 *
 * 扫描 eval/reports/*.raw.json,取每个语料 id **最新一次**可解析的优化结果,
 * 渲染成"原始需求 → 优化后提示 + 改了什么 + ⚠️待拍板 + 评分"的展示文档。
 * 不手改、不编造:展示的就是引擎真实跑出来的东西。
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEngineOutput, MAX_TOTAL, type Grounding } from "../eval/score.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPORTS_DIR = join(ROOT, "eval", "reports");
const CORPUS_DIR = join(ROOT, "eval", "corpus");
const OUT = join(ROOT, "docs", "EXAMPLES.md");

const DEFAULT_SHOWCASE = ["001-fix-login-bug", "004-optimize-perf", "009-cleanup-old-data", "011-review-orders"];

type RawEntry = { id: string; before?: number; after?: number; judgeAfter?: number; grounding?: Grounding | null; raw?: string };
type Captured = { entry: RawEntry; optimized: string; changes: string | null; decisions: string | null };

function loadCorpusMap(): Map<string, { title: string; raw: string }> {
  const m = new Map<string, { title: string; raw: string }>();
  for (const f of readdirSync(CORPUS_DIR).filter((x) => x.endsWith(".json"))) {
    const c = JSON.parse(readFileSync(join(CORPUS_DIR, f), "utf8")) as { id: string; title: string; raw: string };
    m.set(c.id, { title: c.title, raw: c.raw });
  }
  return m;
}

/** 取每个 id 最新一次能解析出 optimized 的产物。 */
function captureLatest(): Map<string, Captured> {
  const captured = new Map<string, Captured>();
  if (!existsSync(REPORTS_DIR)) return captured;
  const reports = readdirSync(REPORTS_DIR)
    .filter((f) => f.endsWith(".raw.json"))
    .sort()
    .reverse(); // 文件名含时间戳,逆序=最新在前
  for (const file of reports) {
    let entries: RawEntry[];
    try {
      entries = JSON.parse(readFileSync(join(REPORTS_DIR, file), "utf8")) as RawEntry[];
    } catch {
      continue;
    }
    for (const e of entries) {
      if (!e.id || captured.has(e.id) || !e.raw) continue;
      const p = parseEngineOutput(e.raw);
      if (p.optimized) {
        captured.set(e.id, { entry: e, optimized: p.optimized, changes: p.changes, decisions: p.decisions });
      }
    }
  }
  return captured;
}

function scoreLine(e: RawEntry): string {
  const parts: string[] = [];
  if (typeof e.before === "number" && typeof e.after === "number") {
    parts.push(`自评清晰度 **${e.before}/${MAX_TOTAL} → ${e.after}/${MAX_TOTAL}**`);
  }
  if (typeof e.judgeAfter === "number") parts.push(`独立裁判 **${e.judgeAfter}/${MAX_TOTAL}**`);
  if (e.grounding) parts.push(`扎根核验 ${e.grounding.verifiedReal}/${e.grounding.referenced} 真实${e.grounding.fabricated.length ? `,编造 ${e.grounding.fabricated.length} ⚠️` : ",0 编造"}`);
  return parts.join(" · ");
}

function main(): void {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_SHOWCASE;
  const corpus = loadCorpusMap();
  const captured = captureLatest();

  const L: string[] = [];
  L.push("# 真实优化示例");
  L.push("");
  L.push("> 下面每个例子都是 `/优化` 引擎在评测 fixture(`eval/fixtures/sample-app/`,一个小型全栈 TS 应用)上**真实跑出来**的结果,由 `scripts/make-examples.ts` 从评测产物自动生成,**未手工修改**。");
  L.push("> 重新生成:`npm run examples`。");
  L.push("");
  L.push("一句话粗糙需求 →(探查真实代码)→ 清晰、具体、扎根真实文件、标好范围与待拍板项的可执行提示。");
  L.push("");

  let shown = 0;
  for (const id of ids) {
    const c = corpus.get(id);
    const cap = captured.get(id);
    if (!c || !cap) {
      L.push(`<!-- 跳过 ${id}:${!c ? "无此语料" : "评测产物里暂无可解析结果,先跑 npm run eval"} -->`);
      continue;
    }
    shown++;
    L.push(`## ${shown}. ${c.title}`);
    L.push("");
    L.push(`**原始需求:** 「${c.raw}」`);
    const sl = scoreLine(cap.entry);
    if (sl) L.push(`\n${sl}`);
    L.push("");
    L.push("**优化后(可直接执行的提示):**");
    L.push("");
    L.push("````markdown");
    L.push(cap.optimized.trim());
    L.push("````");
    if (cap.changes) {
      L.push("");
      L.push("**改了什么:**");
      L.push("");
      L.push(cap.changes.trim());
    }
    if (cap.decisions && cap.decisions.trim() !== "无") {
      L.push("");
      L.push("**⚠️ 需用户拍板:**");
      L.push("");
      L.push(cap.decisions.trim());
    }
    L.push("");
    L.push("---");
    L.push("");
  }

  if (shown === 0) {
    L.push("_(暂无可展示的真实结果——先运行 `npm run eval` 生成评测产物,再 `npm run examples`。)_");
  }

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, L.join("\n") + "\n", "utf8");
  console.log(`✓ 已生成 ${OUT}(展示 ${shown}/${ids.length} 例)`);
}

main();
