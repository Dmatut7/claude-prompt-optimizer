/**
 * apply-bugs.ts (express) — round 39:把 8 枚缺陷确定性注入到 express 克隆,作**第二个仓**的召回靶,
 * 用来检验 round 37"弱执行者下优化大幅提升召回/降误报"的结论**是否跨仓/跨代码库泛化**。
 *
 * 前置:express 已克隆在 eval/.cache/express(早先 round 已克隆)。
 *   node --experimental-strip-types eval/recall-express/apply-bugs.ts
 * 幂等;find 命中数≠1 报错。注入物在 .cache(gitignore),本脚本+答案键已提交→可复现。
 */
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "express");

type Bug = { id: string; file: string; find: string; replace: string; note: string };
const BUGS: Bug[] = [
  { id: "E1", file: "lib/request.js", find: "return !this.fresh;", replace: "return this.fresh;",
    note: "req.stale 取反丢了:stale 变成 fresh 的同义词 → 缓存新鲜/陈旧判断整反" },
  { id: "E2", file: "lib/request.js", find: "(status >= 200 && status < 300)", replace: "(status > 200 && status < 300)",
    note: "req.fresh 把 200 排除出 2xx 区间(>= 改 >)→ 200 响应不再做新鲜度校验" },
  { id: "E3", file: "lib/response.js", find: "  var status = 302;", replace: "  var status = 301;",
    note: "res.redirect 默认状态 302(临时)被改成 301(永久)→ 动态重定向被浏览器永久缓存" },
  { id: "E4", file: "lib/request.js", find: "addrs.reverse().pop()", replace: "addrs.reverse().shift()",
    note: "req.ips 该去掉 socket 地址(reverse 后的末位)却用 shift 去了首位 → 代理链 IP 列表错位" },
  { id: "E5", file: "lib/response.js", find: "if (req.method === 'HEAD') {", replace: "if (req.method !== 'HEAD') {",
    note: "res.send HEAD 判断取反 → HEAD 请求反而发送了 body、其它方法反而不发 → 违反 HTTP" },
  { id: "E6", file: "lib/response.js", find: "204 === this.statusCode || 304 === this.statusCode", replace: "204 !== this.statusCode || 304 !== this.statusCode",
    note: "res.send 剥离无关头的条件取反 → 除 204/304 外所有响应都被剥掉 Content-Type/Length" },
  { id: "E7", file: "lib/response.js", find: "var generateETag = !this.get('ETag')", replace: "var generateETag = this.get('ETag')",
    note: "res.send 生成 ETag 的条件取反(去掉 !)→ 只有已有 ETag 才生成、新响应反而不生成 → 缓存失效" },
  { id: "E8", file: "lib/response.js", find: "if (code < 100 || code > 999) {", replace: "if (code <= 100 || code >= 999) {",
    note: "res.status 区间校验 off-by-one(< 改 <=、> 改 >=)→ 合法的 100 和 999 被误拒" },
];

function main(): void {
  if (!existsSync(REPO)) {
    console.error("✗ 未找到 express 克隆。先:\n  git clone --depth 1 https://github.com/expressjs/express eval/.cache/express");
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

  // ★ round 42 加固:删 .git 中和,防审查执行者跑 `git diff` 读出注入差异 = 读答案键
  // (round 41 在 express-latent 上踩坑后回填到本 r39 harness;gen 在此前、仓干净时已完成,不受影响)。
  const gitDir = join(REPO, ".git");
  if (existsSync(gitDir)) { rmSync(gitDir, { recursive: true, force: true }); console.log("✓ 已删除 express/.git(防执行者读 git diff 作弊)"); }
}

main();
