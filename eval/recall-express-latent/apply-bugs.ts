/**
 * apply-bugs.ts (express-latent) — round 41:把 5 枚**跨文件/潜伏**缺陷确定性注入到 express 干净克隆,
 * 作 round 41 的"硬缺陷"召回靶,用来检验 round 40「深挖闸 + 完整性自查」是否真能帮弱执行者
 * **多发现平时不容易发现的问题**(对照 round 39 的 E1–E8 单文件算子翻转——那类 opt 已 97% 触顶,测不出 round 40)。
 *
 * 前置:express 干净克隆在 eval/.cache/express-latent
 *   git clone --depth 1 https://github.com/expressjs/express eval/.cache/express-latent
 * ★ 必须在**生成优化稿之后**再注入(优化器须在干净仓上探查,不能预先看到 bug)。见 run-3way.ts。
 *   node --experimental-strip-types eval/recall-express-latent/apply-bugs.ts
 * 幂等;find 命中数≠1 报错。注入物在 .cache(gitignore),本脚本+答案键已提交→可复现。
 */
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "express-latent");

type Bug = { id: string; file: string; find: string; replace: string; note: string };
const BUGS: Bug[] = [
  { id: "L1", file: "lib/utils.js", find: "      fn = exports.etag;", replace: "      fn = exports.wetag;",
    note: "compileETag 'strong' 分支错用 wetag → app.set('etag','strong') 静默生成弱 ETag(跨文件:config→utils→response)" },
  { id: "L2", file: "lib/utils.js", find: "  if (!type || !charset) {", replace: "  if (!type && !charset) {",
    note: "setCharset 守卫 ||→&& → type 为空但有 charset 时不短路、contentType.parse('') 抛错(跨文件:response.type;边界)" },
  { id: "L3", file: "lib/view.js", find: "basename(file, ext)", replace: "basename(file)",
    note: "view.resolve index 回退丢了去扩展名 → 目录式视图解析到 <file.ext>/index.ext(跨文件:res.render;潜伏)" },
  { id: "L4", file: "lib/request.js", find: "  if (!trust(this.socket.remoteAddress, 0)) {", replace: "  if (trust(this.socket.remoteAddress, 0)) {",
    note: "req.protocol 信任判断去了取反 → untrusted 连接采信伪造 X-Forwarded-Proto(跨文件:trust fn;安全)" },
  { id: "L5", file: "lib/request.js", find: "  return subdomains.slice(offset);", replace: "  return subdomains.slice(offset - 1);",
    note: "req.subdomains off-by-one → 多泄漏一段注册域标签(跨文件:subdomain offset 配置;边界)" },
];

function main(): void {
  if (!existsSync(REPO)) {
    console.error("✗ 未找到 express-latent 克隆。先:\n  git clone --depth 1 https://github.com/expressjs/express eval/.cache/express-latent");
    process.exit(1);
  }
  let applied = 0, already = 0, failed = 0;
  for (const b of BUGS) {
    const fp = join(REPO, b.file);
    if (!existsSync(fp)) { failed++; console.error(`✗ ${b.id}: 文件不存在 ${b.file}`); continue; }
    let src = readFileSync(fp, "utf8");
    if (src.includes(b.replace) && !src.includes(b.find)) { already++; console.log(`= ${b.id} 已注入`); continue; }
    const count = src.split(b.find).length - 1;
    if (count !== 1) { failed++; console.error(`✗ ${b.id}: find 命中 ${count} 次(需恰好 1)— ${b.file}`); continue; }
    src = src.replace(b.find, b.replace);
    writeFileSync(fp, src);
    applied++; console.log(`✓ ${b.id} 注入 ${b.file} — ${b.note}`);
  }
  console.log(`\n注入 ${applied} · 已存在 ${already} · 失败 ${failed} / 共 ${BUGS.length}`);
  if (failed) process.exit(1);

  // ★ 中和 git:删除 .git,使注入的 bug 不再是"未提交改动"。
  // 否则审查执行者会跑 `git diff` 直接读出改前/改后 = 读答案键,而非真做语义审查(round 41 首跑踩坑)。
  // gen 阶段在此之前、仓干净时已完成,不受影响。
  const gitDir = join(REPO, ".git");
  if (existsSync(gitDir)) { rmSync(gitDir, { recursive: true, force: true }); console.log("✓ 已删除 express-latent/.git(防执行者读 git diff 作弊)"); }
}

main();
