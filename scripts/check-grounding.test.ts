import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractPaths, checkGrounding } from "./check-grounding.ts";

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), "..", "eval", "fixtures", "sample-app");

test("extractPaths 抓取路径,忽略 URL/版本号/行号/裸词", () => {
  const txt =
    "改 `src/server/auth/session.ts`;参照 lib/router/index.js;见 https://example.com/x;" +
    "版本 1.2.3;裸词 hello 不算;带行号 foo/bar.py:42 也算;行号范围 L278/108、40/51 不算。";
  const ps = extractPaths(txt);
  assert.ok(ps.includes("src/server/auth/session.ts"));
  assert.ok(ps.includes("lib/router/index.js"));
  assert.ok(ps.includes("foo/bar.py"));
  assert.ok(!ps.some((p) => p.includes("example.com")), "URL 应被排除");
  assert.ok(!ps.includes("1.2.3"), "版本号应被排除");
  assert.ok(!ps.includes("hello"));
  assert.ok(!ps.some((p) => /^L?\d/.test(p)), "行号/范围应被排除");
});

test("checkGrounding:真实路径全部命中(fixture)", () => {
  const r = checkGrounding(
    FIXTURE,
    "改 `src/server/auth/session.ts`,参照 `src/server/orders/orders.service.ts`,保护 `src/server/auth/password.ts`。",
  );
  assert.equal(r.referenced, 3);
  assert.equal(r.found, 3);
  assert.equal(r.missing.length, 0);
});

test("checkGrounding:编造的带扩展名路径被标为未找到", () => {
  const r = checkGrounding(FIXTURE, "真 `src/server/auth/session.ts`;假 `src/server/auth/jwt.ts`、`src/totally/made-up.ts`。");
  assert.equal(r.found, 1);
  assert.deepEqual(r.missing.sort(), ["src/server/auth/jwt.ts", "src/totally/made-up.ts"]);
});

test("checkGrounding:裸文件名也能解析(backends.py 式引用)", () => {
  // 引擎常在确立父目录后用裸名引用文件;应能按 basename 命中。
  const r = checkGrounding(FIXTURE, "重点看 `session.ts`、`orders.service.ts`、`reportBuilder.ts`。");
  assert.equal(r.referenced, 3);
  assert.equal(r.found, 3);
});

test("checkGrounding:后缀匹配(缺首段)也能命中", () => {
  const r = checkGrounding(FIXTURE, "见 `auth/session.ts` 与 `sample-app/src/server/auth/login.ts`。");
  assert.equal(r.found, 2);
  assert.equal(r.missing.length, 0);
});

test("checkGrounding:无扩展名的散文枚举不计入分母", () => {
  const r = checkGrounding(FIXTURE, "支持 sqlite3/postgresql/mysql 三种后端。");
  assert.equal(r.referenced, 0, "散文式 a/b/c 不应被当作路径计分");
  assert.equal(r.ratio, 1);
});

test("checkGrounding:真实目录引用计为命中", () => {
  const r = checkGrounding(FIXTURE, "审查 `src/server/auth/` 整个目录。");
  assert.equal(r.found, 1);
  assert.equal(r.missing.length, 0);
});
