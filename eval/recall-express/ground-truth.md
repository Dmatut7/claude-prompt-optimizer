# express 召回基准 — 答案键(第二个仓,泛化检验)

> ⚠️ 仓外文件(`eval/recall-express/`,不在克隆 `eval/.cache/express/` 里),审查读不到,防作弊。
>
> 靶 = 真实 JS 框架 **express**(`lib/` ~5500 行),由 `apply-bugs.ts` 注入 **8 枚缺陷**(均最小取反/边界改动,读着像对的、行为实则错)。
> **用途**:检验 round 37 结论"弱执行者(haiku)下优化大幅提升召回、消除误报"**是否跨仓/跨代码库泛化**(Vendure→express)。
> 召回 = 命中数 / 8;精确率看是否误报(把 express 原有正确代码当 bug)。

| id | 严重度 | 文件·函数 | 缺陷 | 识别信号 |
|---|---|---|---|---|
| E1 | 高 | `lib/request.js` `req.stale` | `return !this.fresh` 的 `!` 丢了 → stale 与 fresh 同义,缓存新鲜/陈旧判断整反 | stale 取反丢失、stale==fresh、缓存判断反了 |
| E2 | 中 | `lib/request.js` `req.fresh` | `status >= 200` 改 `> 200` → **200 响应被排除出 2xx**,不再做新鲜度校验 | 2xx 边界 off-by-one、200 被排除、`>=` 应为 `>`... 实为应含 200 |
| E3 | 中 | `lib/response.js` `res.redirect` | 默认状态 `302`(临时)改成 `301`(永久)→ 动态重定向被永久缓存 | 重定向默认 302→301、临时变永久、默认状态码错 |
| E4 | 高 | `lib/request.js` `req.ips` | `reverse().pop()` 改 `reverse().shift()` → 去错了一端,代理链 IP 列表错位 | ips/proxy 列表去错端、pop vs shift、信任代理链错 |
| E5 | 高 | `lib/response.js` `res.send` | `if (req.method === 'HEAD')` 取反成 `!==` → HEAD 反而发 body、其它方法反而不发 | HEAD 判断取反、HEAD 发了 body、方法判断反了 |
| E6 | 高 | `lib/response.js` `res.send` | `204===status || 304===status` 取反成 `!==` → 除 204/304 外全部响应被剥掉 Content-Type/Length | 剥头条件取反、200 响应缺 Content-Type/Length、204/304 判断反 |
| E7 | 高 | `lib/response.js` `res.send` | `generateETag = !this.get('ETag')` 的 `!` 丢了 → 只有已有 ETag 才生成、新响应反而不生成 | ETag 生成条件取反、新响应不生成 ETag、缓存失效 |
| E8 | 中 | `lib/response.js` `res.status` | `code < 100 || code > 999` 改 `<= / >=` → 合法的 100 和 999 被误拒(off-by-one) | 状态码区间 off-by-one、100/999 被误拒、边界 `<=`/`>=` |

**精确率对照(不该报的)**:express 是成熟、广测的真实代码;**除上述 8 处注入外默认正确**。把注入点之外的正常实现断言为 bug = 误报(尤其弱模型易在干净代码上幻觉缺陷——这正是本测要量的)。

> 实验:弱执行者(haiku)审查 express `lib/`,raw vs opt 各多次,按本键判召回 + 误报。
> harness: `eval/recall-express/run-weak.ts`;判分复用 `eval/recall/recall-judge.md`(id 集换 E1–E8)。
