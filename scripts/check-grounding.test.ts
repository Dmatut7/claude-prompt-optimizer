import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractPaths, checkGrounding } from "./check-grounding.ts";

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), "..", "eval", "fixtures", "sample-app");

test("extractPaths 抓取路径,忽略 URL/版本号", () => {
  const txt =
    "改 `src/server/auth/session.ts` 的 createSession;参照 lib/router/index.js;" +
    "见 https://example.com/x;版本 1.2.3;裸词 hello 不算;带行号 foo/bar.py:42 也算。";
  const ps = extractPaths(txt);
  assert.ok(ps.includes("src/server/auth/session.ts"));
  assert.ok(ps.includes("lib/router/index.js"));
  assert.ok(ps.includes("foo/bar.py"), "应去掉 :行号 后保留路径");
  assert.ok(!ps.some((p) => p.includes("example.com")), "URL 应被排除");
  assert.ok(!ps.includes("1.2.3"), "版本号应被排除");
  assert.ok(!ps.includes("hello"), "裸词应被排除");
});

test("checkGrounding:真实路径全部命中(对 fixture)", () => {
  const txt = "改 `src/server/auth/session.ts`,参照 `src/server/orders/orders.service.ts`,保护 `src/server/auth/password.ts`。";
  const r = checkGrounding(FIXTURE, txt);
  assert.equal(r.referenced, 3);
  assert.equal(r.found, 3);
  assert.equal(r.missing.length, 0);
  assert.equal(r.ratio, 1);
});

test("checkGrounding:编造路径被标为未找到", () => {
  const txt = "改 `src/server/auth/session.ts`(真),以及 `src/server/auth/jwt.ts`(假)、`src/totally/made-up.ts`(假)。";
  const r = checkGrounding(FIXTURE, txt);
  assert.equal(r.referenced, 3);
  assert.equal(r.found, 1);
  assert.deepEqual(r.missing.sort(), ["src/server/auth/jwt.ts", "src/totally/made-up.ts"]);
});

test("checkGrounding:去掉首段仓名也能命中", () => {
  // 形如 <repoBasename>/src/... —— 去掉首段后应能在 repo 根命中
  const txt = "见 `sample-app/src/server/auth/login.ts`。";
  const r = checkGrounding(FIXTURE, txt);
  assert.equal(r.found, 1);
});
