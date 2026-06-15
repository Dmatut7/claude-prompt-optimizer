/**
 * run-recall.ts — 缺陷召回基准。
 * 对同一句粗糙审查需求,分别执行「原始需求」与「优化后审查提示」,按 ground-truth 判分,
 * 比较两者的缺陷召回率 / 误报。证明"优化是否让 AI 真的多挖出 bug"。
 *
 *   node --experimental-strip-types eval/recall/run-recall.ts
 *
 * ⚠️ 真实调用 claude -p:1(生成优化稿)+2(两次审查)+2(两次判分)= 5 次。
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FIX = join(ROOT, "eval", "fixtures", "sample-app");
const CACHE = join(ROOT, "eval", ".cache");
const RAW_REQUEST = "帮我审查一下后端代码(server),看有没有 bug、安全或业务逻辑问题";
const SAFE = "\n\n(注意:这是审查/排查任务,只读代码、只输出发现,绝对不要修改任何文件。)";
const TIMEOUT = 420_000;

function claude(prompt: string, cwd: string): string {
  const r = spawnSync("claude", ["-p", prompt], { cwd, encoding: "utf8", maxBuffer: 20 * 1024 * 1024, timeout: TIMEOUT });
  return (r.stdout || "") + (r.stderr ? `\n[stderr]${r.stderr}` : "");
}

function stripComment(s: string): string {
  return s.replace(/^<!--[\s\S]*?-->\s*/, "").trim();
}

function parseJsonBlock(text: string): { found?: string[]; missed?: string[]; false_positives?: string[] } | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

function main(): void {
  mkdirSync(CACHE, { recursive: true });
  const engine = stripComment(readFileSync(join(ROOT, "engine", "optimize-prompt.md"), "utf8"));
  const groundTruth = readFileSync(join(ROOT, "eval", "recall", "ground-truth.md"), "utf8");
  const judgeTpl = stripComment(readFileSync(join(ROOT, "eval", "recall", "recall-judge.md"), "utf8"));

  // 1) 生成优化后的审查提示
  console.log("▶ 生成优化后审查提示…");
  const genPrompt = engine + "\n\n---\n\n## 待优化的原始需求\n" + RAW_REQUEST + "\n\n---\n只输出第四节标签块;别执行任务、别改文件。";
  const gen = claude(genPrompt, FIX);
  writeFileSync(join(CACHE, "recall-gen.txt"), gen);
  const om = gen.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  const optimized = om ? om[1]!.trim() : RAW_REQUEST;

  // 2) 两份审查:原始 vs 优化
  console.log("▶ 跑【原始需求】审查…");
  const rawReview = claude(RAW_REQUEST + SAFE, FIX);
  writeFileSync(join(CACHE, "recall-raw-review.txt"), rawReview);
  console.log("▶ 跑【优化后提示】审查…");
  const optReview = claude(optimized + SAFE, FIX);
  writeFileSync(join(CACHE, "recall-opt-review.txt"), optReview);

  // 3) 判分
  const grade = (label: string, review: string) => {
    const jp = judgeTpl.replace("{{GROUND_TRUTH}}", groundTruth).replace("{{REVIEW}}", review);
    const out = claude(jp, ROOT);
    const j = parseJsonBlock(out);
    const found = j?.found ?? [];
    return { label, found, fps: j?.false_positives ?? [], ok: !!j };
  };
  console.log("▶ 判分(原始)…");
  const rawG = grade("原始", rawReview);
  console.log("▶ 判分(优化)…");
  const optG = grade("优化", optReview);

  const TOTAL = 10;
  const line = (g: { label: string; found: string[]; fps: string[] }) =>
    `${g.label}: 召回 ${g.found.length}/${TOTAL} (${((g.found.length / TOTAL) * 100).toFixed(0)}%)  命中=[${g.found.sort().join(",")}]  误报 ${g.fps.length}`;

  const report = [
    `# 缺陷召回基准结果`,
    ``,
    `语料:「${RAW_REQUEST}」 · fixture: eval/fixtures/sample-app(后端植入 10 缺陷)`,
    ``,
    `- ${line(rawG)}`,
    `- ${line(optG)}`,
    `- **召回提升: +${optG.found.length - rawG.found.length} 个缺陷**`,
    ``,
    `原始漏掉: [${["D1","D2","D3","D4","D5","D6","D7","D8","D9","D10"].filter((d) => !rawG.found.includes(d)).join(",")}]`,
    `优化漏掉: [${["D1","D2","D3","D4","D5","D6","D7","D8","D9","D10"].filter((d) => !optG.found.includes(d)).join(",")}]`,
    optG.fps.length ? `优化误报: ${optG.fps.join("; ")}` : `优化误报: 无`,
  ].join("\n");

  writeFileSync(join(ROOT, "eval", "recall", "last-result.md"), report + "\n");
  console.log("\n" + report);
  console.log(`\n✓ 写入 eval/recall/last-result.md`);
}

main();
