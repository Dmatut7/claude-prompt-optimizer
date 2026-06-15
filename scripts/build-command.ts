/**
 * build-command.ts
 * 把唯一事实来源 engine/optimize-prompt.md 注入命令模板,
 * 生成可直接安装/使用的斜杠命令 .claude/commands/优化.md。
 *
 * 运行: node --experimental-strip-types scripts/build-command.ts
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const ENGINE_PATH = join(ROOT, "engine", "optimize-prompt.md");
// 构建产物写到 dist/(不是会被 Claude Code 扫描的 .claude/),由 install.sh 再装到
// 用户级 ~/.claude/commands/。这样仓库本身不注册命令 → 任何项目里 /优化 只出现一个。
const DIST_DIR = join(ROOT, "dist", "commands");

/** 中文命令 /优化 与英文别名 /optimize 共用同一引擎(单一事实来源)。 */
const TARGETS = [
  { template: join(ROOT, "commands", "优化.template.md"), out: join(DIST_DIR, "优化.md") },
  { template: join(ROOT, "commands", "optimize.template.md"), out: join(DIST_DIR, "optimize.md") },
];

const PLACEHOLDER = "{{ENGINE}}";

export function buildCommand(engine: string, template: string): string {
  if (!template.includes(PLACEHOLDER)) {
    throw new Error(`模板缺少占位符 ${PLACEHOLDER}`);
  }
  // 去掉引擎文件顶部的 HTML 注释(构建说明),命令里不需要。
  const engineBody = engine.replace(/^<!--[\s\S]*?-->\s*/, "").trim();
  const generatedNote =
    "<!-- 本文件由 scripts/build-command.ts 自动生成,请勿手改;改优化逻辑请改 engine/optimize-prompt.md -->\n\n";
  const body = template.replace(PLACEHOLDER, engineBody);
  // 注释插在 frontmatter 之后,避免破坏 YAML 头。
  const fmEnd = body.indexOf("\n---", 3);
  if (body.startsWith("---") && fmEnd !== -1) {
    const cut = fmEnd + "\n---".length;
    return body.slice(0, cut) + "\n" + generatedNote + body.slice(cut).replace(/^\n+/, "\n");
  }
  return generatedNote + body;
}

function main(): void {
  const engine = readFileSync(ENGINE_PATH, "utf8");
  for (const { template, out } of TARGETS) {
    mkdirSync(dirname(out), { recursive: true });
    const built = buildCommand(engine, readFileSync(template, "utf8"));
    writeFileSync(out, built, "utf8");
    console.log(`✓ 已生成 ${out} (${built.length} 字符)`);
  }
}

// 仅在直接运行时执行 main(被测试 import 时不执行)。
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
