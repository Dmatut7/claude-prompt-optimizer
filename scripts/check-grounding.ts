/**
 * check-grounding.ts — 确定性扎根校验。
 * 从优化稿(<OPTIMIZED> 文本)里抽取被引用的文件/目录路径,在目标代码库用 fs 核实是否真实存在。
 * 不依赖裁判主观;给出扎根命中率 + 未找到清单(可能是编造,也可能是"待创建新文件",需人工区分)。
 *
 *   node --experimental-strip-types scripts/check-grounding.ts <repoDir> <optimizedFile>
 *
 * 设计要点(经 Django 真实大库验证后强化):
 *  - 过滤噪声:行号(L278/108)、纯数字、URL、版本号、无扩展名的散文枚举(sqlite3/postgresql/mysql)。
 *  - 解析鲁棒:支持裸文件名(backends.py)、后缀匹配、去掉首段仓名/包名嵌套(django/django/...)。
 *  - 计分:只把"带代码扩展名"或"能解析为真实目录"的候选计入分母;散文/行号不计。
 *    带扩展名却找不到 → 列入 missing(疑似编造或待创建)。
 *
 * 也导出纯函数 extractPaths / checkGrounding 供单测。
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, basename } from "node:path";

const CODE_EXT =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|pyi|go|rs|java|rb|php|c|cc|cpp|h|hpp|cs|kt|kts|swift|scala|vue|svelte|html|css|scss|sql|sh|json|ya?ml|toml|ini|cfg|md|txt)$/i;
const LINE_REF = /^L?\d+(\/L?\d+)+$/; // 行号/范围,如 L278/108、40/51

/** 从文本里抽取"像路径"的引用(去重)。含 `/` 或带代码扩展名;过滤 URL/版本号/行号/裸词。 */
export function extractPaths(text: string): string[] {
  const out = new Set<string>();
  const cleaned = text.replace(/https?:\/\/[^\s)）」』"'`]+/gi, " "); // 先抹掉 URL
  const re = /`?([A-Za-z0-9_.@~-]+(?:\/[A-Za-z0-9_.@~-]+)+|[A-Za-z0-9_.@-]+\.[A-Za-z0-9]{1,6})`?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    let p = m[1]!;
    p = p.replace(/[:#].*$/, ""); // 去 :行号 / #锚点
    p = p.replace(/[.,;:)\]}>'"]+$/, ""); // 去尾随标点
    p = p.replace(/^\.\//, "");
    if (!p || p.length < 3) continue;
    if (!p.includes("/") && !CODE_EXT.test(p)) continue; // 既无斜杠又无扩展名 → 跳
    if (/^https?:\/\//i.test(p)) continue;
    if (/^\d+(\.\d+)+$/.test(p)) continue; // 版本号
    if (LINE_REF.test(p)) continue; // 行号/范围
    if (p.startsWith("@") && !p.includes("/")) continue;
    out.add(p);
  }
  return [...out];
}

type RepoIndex = { files: string[]; fileSet: Set<string>; dirSet: Set<string>; baseSet: Set<string>; dirBaseSet: Set<string> };

const SKIP_DIRS = new Set([".git", "node_modules", "dist", ".cache", ".venv", "venv", "__pycache__", ".tox", "target", "build"]);

function buildIndex(repoDir: string, cap = 200_000): RepoIndex {
  const files: string[] = [];
  const dirSet = new Set<string>();
  const dirBaseSet = new Set<string>();
  const walk = (abs: string, rel: string): void => {
    if (files.length >= cap) return;
    let ents;
    try {
      ents = readdirSync(abs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        dirSet.add(r);
        dirBaseSet.add(e.name);
        walk(join(abs, e.name), r);
      } else if (e.isFile()) {
        files.push(r);
        if (files.length >= cap) return;
      }
    }
  };
  walk(repoDir, "");
  return { files, fileSet: new Set(files), dirSet, baseSet: new Set(files.map((f) => basename(f))), dirBaseSet };
}

/** 候选是否能在索引里解析为真实文件/目录(多种归一化)。 */
function resolves(cand: string, idx: RepoIndex): boolean {
  if (idx.fileSet.has(cand) || idx.dirSet.has(cand)) return true;
  const segs = cand.split("/");
  if (segs.length > 1) {
    const tail = segs.slice(1).join("/"); // 去掉首段(仓名/包名)
    if (idx.fileSet.has(tail) || idx.dirSet.has(tail)) return true;
    const suffix = "/" + cand;
    if (idx.files.some((f) => f.endsWith(suffix))) return true;
    if ([...idx.dirSet].some((d) => d.endsWith(suffix))) return true;
  } else {
    // 裸名:文件 basename 或目录名命中
    if (idx.baseSet.has(cand) || idx.dirBaseSet.has(cand)) return true;
  }
  return false;
}

export type GroundingResult = { referenced: number; found: number; missing: string[]; ratio: number };

export function checkGrounding(repoDir: string, optimizedText: string): GroundingResult {
  const idx = buildIndex(repoDir);
  const missing: string[] = [];
  let found = 0;
  let referenced = 0;
  for (const c of extractPaths(optimizedText)) {
    const ok = resolves(c, idx);
    if (ok) {
      referenced++;
      found++;
    } else if (CODE_EXT.test(c)) {
      // 声称是某文件却找不到 → 计入分母并标记(疑似编造/待创建)
      referenced++;
      missing.push(c);
    }
    // 否则:无扩展名且未解析 → 散文/噪声,不计分母
  }
  return { referenced, found, missing, ratio: referenced ? found / referenced : 1 };
}

function main(): void {
  const [repoDir, file] = process.argv.slice(2);
  if (!repoDir || !file) {
    console.error("用法: node --experimental-strip-types scripts/check-grounding.ts <repoDir> <optimizedFile>");
    process.exit(2);
  }
  if (!existsSync(repoDir)) {
    console.error(`代码库目录不存在: ${repoDir}`);
    process.exit(2);
  }
  const text = readFileSync(file, "utf8");
  const m = text.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  const r = checkGrounding(repoDir, m ? m[1]! : text);
  console.log(`扎根校验 @ ${repoDir}`);
  console.log(`  路径引用: ${r.referenced}  真实存在: ${r.found}  命中率: ${(r.ratio * 100).toFixed(0)}%`);
  if (r.missing.length) {
    console.log(`  未找到(疑似编造,或待创建的新文件——需人工判断):`);
    for (const p of r.missing) console.log(`    - ${p}`);
  } else if (r.referenced) {
    console.log(`  ✓ 全部 ${r.referenced} 处路径引用均真实存在,零编造。`);
  }
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main();
