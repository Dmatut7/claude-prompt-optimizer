/**
 * check-grounding.ts — 确定性扎根校验。
 * 从优化稿(<OPTIMIZED> 文本)里抽取被引用的文件路径,在目标代码库用 fs 核实它们是否真实存在。
 * 不依赖裁判主观;给出扎根命中率 + 未找到清单(可能是编造,也可能是"待创建新文件",需人工区分)。
 *
 *   node --experimental-strip-types scripts/check-grounding.ts <repoDir> <optimizedFile>
 *
 * 也导出纯函数 extractPaths / checkGrounding 供单测。
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, isAbsolute } from "node:path";

const CODE_EXT =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|pyi|go|rs|java|rb|php|c|cc|cpp|h|hpp|cs|kt|kts|swift|scala|vue|svelte|html|css|scss|sql|sh|json|ya?ml|toml|ini|cfg|md|txt)$/i;

/** 从文本里抽取"像文件路径"的引用(去重)。要求含 `/` 或带代码扩展名,降低噪声。 */
export function extractPaths(text: string): string[] {
  const out = new Set<string>();
  // 先整段抹掉 URL,避免把 `example.com/x` 当成代码库路径。
  const cleaned = text.replace(/https?:\/\/[^\s)）」』"'`]+/gi, " ");
  // 用一个宽松正则扫描候选 token(含 `/` 的路径,或带扩展名的文件)。
  const re = /`?([A-Za-z0-9_.@~-]+(?:\/[A-Za-z0-9_.@~-]+)+|[A-Za-z0-9_.@-]+\.[A-Za-z0-9]{1,6})`?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    let p = m[1]!;
    p = p.replace(/[:#].*$/, ""); // 去掉 :行号 / #锚点
    p = p.replace(/[.,;:)\]}>'"]+$/, ""); // 去掉尾随标点
    p = p.replace(/^\.\//, ""); // 去掉前导 ./
    if (!p || p.length < 3) continue;
    const hasSlash = p.includes("/");
    const hasCodeExt = CODE_EXT.test(p);
    // 只收"看起来确实是代码库路径"的:含斜杠,或带代码扩展名。纯 URL / 版本号等排除。
    if (!hasSlash && !hasCodeExt) continue;
    if (/^https?:\/\//i.test(p)) continue; // URL
    if (/^\d+(\.\d+)+$/.test(p)) continue; // 版本号 1.2.3
    if (p.startsWith("@") && !p.includes("/")) continue; // 裸 scope
    out.add(p);
  }
  return [...out];
}

export type GroundingResult = {
  referenced: number;
  found: number;
  missing: string[];
  ratio: number; // found / referenced (referenced=0 → 1)
};

/** 在 repoDir 下核实路径是否存在(文件或目录)。带几种常见归一化尝试。 */
function pathExists(repoDir: string, p: string): boolean {
  const tryOne = (rel: string): boolean => {
    if (!rel) return false;
    const full = isAbsolute(rel) ? rel : join(repoDir, rel);
    try {
      statSync(full);
      return true;
    } catch {
      return false;
    }
  };
  if (tryOne(p)) return true;
  // 若引用形如 `<repoBasename>/...`,而我们已在 repo 根,去掉首段再试。
  const segs = p.split("/");
  if (segs.length > 1 && tryOne(segs.slice(1).join("/"))) return true;
  return false;
}

export function checkGrounding(repoDir: string, optimizedText: string): GroundingResult {
  const paths = extractPaths(optimizedText);
  const missing: string[] = [];
  let found = 0;
  for (const p of paths) {
    if (pathExists(repoDir, p)) found++;
    else missing.push(p);
  }
  return {
    referenced: paths.length,
    found,
    missing,
    ratio: paths.length ? found / paths.length : 1,
  };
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
  // 只看 <OPTIMIZED> 块(若有),否则整篇。
  const m = text.match(/<OPTIMIZED>([\s\S]*?)<\/OPTIMIZED>/i);
  const r = checkGrounding(repoDir, m ? m[1]! : text);
  console.log(`扎根校验 @ ${repoDir}`);
  console.log(`  引用路径: ${r.referenced}  真实存在: ${r.found}  命中率: ${(r.ratio * 100).toFixed(0)}%`);
  if (r.missing.length) {
    console.log(`  未找到(疑似编造,或待创建的新文件——需人工判断):`);
    for (const p of r.missing) console.log(`    - ${p}`);
  } else if (r.referenced) {
    console.log(`  ✓ 全部引用路径均真实存在,零编造。`);
  }
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main();
