/**
 * score.ts — 解析引擎输出 + 按评分卡汇总。纯函数,不调用 claude,可单测。
 */

export const DIMENSIONS = [
  { key: "intent", label: "意图识别" },
  { key: "goal", label: "目标明确" },
  { key: "context_files", label: "关键上下文与真实文件" },
  { key: "scope", label: "范围界定" },
  { key: "constraints", label: "约束" },
  { key: "acceptance", label: "验收标准" },
  { key: "ambiguity_flagging", label: "歧义标注" },
  { key: "defect_coverage", label: "业务缺陷覆盖" },
] as const;

export type DimensionKey = (typeof DIMENSIONS)[number]["key"];
export const MAX_PER_DIM = 5;
export const MAX_TOTAL = DIMENSIONS.length * MAX_PER_DIM; // 35

export type BeforeAfter = { before: number; after: number };
export type Scorecard = { dimensions: Record<DimensionKey, BeforeAfter> };

export type ParsedOutput = {
  optimized: string | null;
  scorecard: Scorecard | null;
  changes: string | null;
  decisions: string | null;
  assumptions: string | null;
  scorecardError?: string;
};

function extractTag(text: string, tag: string): string | null {
  const m = text.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m && m[1] !== undefined ? m[1].trim() : null;
}

/** 去掉 ```json ... ``` 围栏,容忍裸 JSON。 */
function stripCodeFence(s: string): string {
  return s
    .replace(/^```[a-zA-Z]*\s*/m, "")
    .replace(/```\s*$/m, "")
    .trim();
}

function clamp(n: unknown): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(MAX_PER_DIM, v));
}

export function parseScorecard(raw: string): { card: Scorecard | null; error?: string } {
  let obj: unknown;
  try {
    obj = JSON.parse(stripCodeFence(raw));
  } catch (e) {
    return { card: null, error: `JSON 解析失败: ${(e as Error).message}` };
  }
  const dims = (obj as { dimensions?: unknown })?.dimensions;
  if (!dims || typeof dims !== "object") {
    return { card: null, error: "缺少 dimensions 字段" };
  }
  const out = {} as Record<DimensionKey, BeforeAfter>;
  const missing: string[] = [];
  for (const { key } of DIMENSIONS) {
    const d = (dims as Record<string, unknown>)[key] as
      | { before?: unknown; after?: unknown }
      | undefined;
    if (!d) {
      missing.push(key);
      out[key] = { before: 0, after: 0 };
    } else {
      out[key] = { before: clamp(d.before), after: clamp(d.after) };
    }
  }
  const error = missing.length ? `缺少维度: ${missing.join(", ")}` : undefined;
  return { card: { dimensions: out }, error };
}

export function parseEngineOutput(text: string): ParsedOutput {
  const scRaw = extractTag(text, "SCORECARD");
  let scorecard: Scorecard | null = null;
  let scorecardError: string | undefined;
  if (scRaw) {
    const r = parseScorecard(scRaw);
    scorecard = r.card;
    scorecardError = r.error;
  } else {
    scorecardError = "未找到 <SCORECARD> 标签";
  }
  return {
    optimized: extractTag(text, "OPTIMIZED"),
    scorecard,
    changes: extractTag(text, "CHANGES"),
    decisions: extractTag(text, "DECISIONS"),
    assumptions: extractTag(text, "ASSUMPTIONS"),
    scorecardError,
  };
}

export function totals(card: Scorecard): { before: number; after: number } {
  let before = 0;
  let after = 0;
  for (const { key } of DIMENSIONS) {
    before += card.dimensions[key].before;
    after += card.dimensions[key].after;
  }
  return { before, after };
}

/** 完整度:除评分卡外,4 个内容标签是否都在(0–1)。用于发现引擎漏标签。 */
export function completeness(p: ParsedOutput): number {
  const fields = [p.optimized, p.changes, p.decisions, p.assumptions];
  const present = fields.filter((f) => f && f.length > 0).length;
  return present / fields.length;
}

// ── 独立裁判输出解析 ──────────────────────────────────────────

export type Grounding = { referenced: number; verifiedReal: number; fabricated: string[] };

export type JudgeOutput = {
  scorecard: Scorecard | null;
  scorecardError?: string;
  grounding: Grounding | null;
  notes: string | null;
};

export function parseGrounding(raw: string): Grounding | null {
  let obj: unknown;
  try {
    obj = JSON.parse(stripCodeFence(raw));
  } catch {
    return null;
  }
  const o = obj as { referenced?: unknown; verified_real?: unknown; fabricated?: unknown };
  const referenced = Number(o.referenced);
  const verifiedReal = Number(o.verified_real);
  const fabricated = Array.isArray(o.fabricated) ? o.fabricated.map(String) : [];
  return {
    referenced: Number.isFinite(referenced) ? Math.max(0, referenced) : 0,
    verifiedReal: Number.isFinite(verifiedReal) ? Math.max(0, verifiedReal) : 0,
    fabricated,
  };
}

export function parseJudgeOutput(text: string): JudgeOutput {
  const scRaw = extractTag(text, "SCORECARD");
  let scorecard: Scorecard | null = null;
  let scorecardError: string | undefined;
  if (scRaw) {
    const r = parseScorecard(scRaw);
    scorecard = r.card;
    scorecardError = r.error;
  } else {
    scorecardError = "未找到 <SCORECARD> 标签";
  }
  const gRaw = extractTag(text, "GROUNDING");
  return {
    scorecard,
    scorecardError,
    grounding: gRaw ? parseGrounding(gRaw) : null,
    notes: extractTag(text, "JUDGE_NOTES"),
  };
}
