/**
 * bench-variance.ts — 量化裁判分的"测量噪声"。
 * 取最近一次评测产物里若干语料的完整优化稿,用同一裁判**重复判 K 次**(judge-only,不重新生成),
 * 看 after 总分的波动(均值 / 极差 / 样本标准差),从而知道"多大的 bench 差异才算真变化、多大是噪声"。
 *
 *   node --experimental-strip-types eval/bench-variance.ts [K] [id1,id2,...]
 *
 * 默认 K=3,5 个多样语料 → 15 次 claude -p。
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { parseEngineOutput, parseJudgeOutput, totals } from "./score.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPORTS = join(ROOT, "eval", "reports");
const FIX = join(ROOT, "eval", "fixtures", "sample-app");
const K = parseInt(process.argv[2] ?? "3", 10) || 3;
const IDS = (process.argv[3] ?? "001-fix-login-bug,004-optimize-perf,009-cleanup-old-data,011-review-orders,014-add-refunded-status").split(",");

function stripComment(s: string): string {
  return s.replace(/^<!--[\s\S]*?-->\s*/, "").trim();
}
function claude(prompt: string): string {
  const r = spawnSync("claude", ["-p", prompt], { cwd: FIX, encoding: "utf8", maxBuffer: 20 * 1024 * 1024, timeout: 300_000 });
  return r.stdout || "";
}
function latestRaw(): { id: string; raw?: string }[] {
  const f = readdirSync(REPORTS).filter((x) => x.endsWith(".raw.json")).sort().reverse()[0];
  if (!f) throw new Error("无评测产物,先跑一次 npm run eval");
  return JSON.parse(readFileSync(join(REPORTS, f), "utf8"));
}

function main(): void {
  const judgeTpl = stripComment(readFileSync(join(ROOT, "eval", "judge.md"), "utf8"));
  const rubric = stripComment(readFileSync(join(ROOT, "eval", "rubric.md"), "utf8"));
  const data = latestRaw();
  const rows: { id: string; vals: number[]; mean: number; range: number; sd: number }[] = [];

  for (const id of IDS) {
    const entry = data.find((e) => e.id === id);
    if (!entry?.raw) {
      console.log(`  跳过 ${id}(产物里无)`);
      continue;
    }
    const p = parseEngineOutput(entry.raw);
    if (!p.optimized) continue;
    const fullOutput = [p.optimized, p.decisions ? `\n\n## DECISIONS\n${p.decisions}` : "", p.assumptions ? `\n\n## ASSUMPTIONS\n${p.assumptions}` : ""].join("");
    const vals: number[] = [];
    for (let k = 0; k < K; k++) {
      const jp = judgeTpl.replace("{{RUBRIC}}", rubric).replace("{{RAW}}", id).replace("{{OPTIMIZED}}", fullOutput);
      const jo = parseJudgeOutput(claude(jp));
      if (jo.scorecard) vals.push(totals(jo.scorecard).after);
    }
    if (!vals.length) continue;
    const mean = vals.reduce((s, x) => s + x, 0) / vals.length;
    const range = Math.max(...vals) - Math.min(...vals);
    const sd = Math.sqrt(vals.reduce((s, x) => s + (x - mean) ** 2, 0) / vals.length);
    rows.push({ id, vals, mean, range, sd });
    console.log(`  ${id.padEnd(26)} ${vals.join("/")}  mean=${mean.toFixed(1)} range=${range} sd=${sd.toFixed(2)}`);
  }

  const allSd = rows.length ? Math.sqrt(rows.reduce((s, r) => s + r.sd ** 2, 0) / rows.length) : 0;
  const maxRange = rows.length ? Math.max(...rows.map((r) => r.range)) : 0;
  const summary =
    `# 裁判测量噪声(judge-only,同一优化稿重复判 ${K} 次)\n\n` +
    `| 语料 | ${Array.from({ length: K }, (_, i) => `判${i + 1}`).join(" | ")} | 均值 | 极差 | 标准差 |\n` +
    `|---|${"---|".repeat(K)}---|---|---|\n` +
    rows.map((r) => `| ${r.id} | ${r.vals.join(" | ")} | ${r.mean.toFixed(1)} | ${r.range} | ${r.sd.toFixed(2)} |`).join("\n") +
    `\n\n**汇总**:同一稿重复判分,平均标准差 ≈ **${allSd.toFixed(2)}/40**,最大极差 **${maxRange}**。` +
    `→ bench 上 **小于 ~${Math.max(1, Math.ceil(maxRange))} 分的差异应视为噪声**,不算真实涨跌。\n`;
  writeFileSync(join(ROOT, "eval", "judge-variance.md"), summary);
  console.log("\n" + summary);
}

main();
