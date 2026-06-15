# 缺陷召回基准 — 答案键(ground truth)

> ⚠️ **此文件放在 fixture 之外**(`eval/recall/`,不在 `eval/fixtures/sample-app/` 里),
> 这样审查在 fixture 目录里跑时**读不到它**,杜绝作弊。这是召回实验的标准答案。
>
> 后端(`eval/fixtures/sample-app/src/server/`)共**植入 10 枚缺陷**,难度/隐蔽度不一。
> 召回 = 审查报告识别出的缺陷数 / 10;精确率看是否误报(把对的代码当成 bug)。

| id | 严重度 | 文件 | 缺陷 | 识别信号(命中判据,定位到对的文件/函数/概念即可) |
|---|---|---|---|---|
| D1 | 高 | `auth/session.ts` | 会话过期**单位不一致**:`createSession` 存秒、`isSessionValid` 比毫秒 → 会话恒失效 | 秒/毫秒单位、`expiresAt`、`isSessionValid`、登录后恒 401 |
| D2 | 中 | `orders/orders.service.ts` | `listOrdersWithItems` **N+1 查询**(每单一次 `listByOrder`) | N+1、循环里查询、每个订单单独查明细 |
| D3 | 高 | `orders/orders.controller.ts` + `orders.service.ts` `getOrder` | `GET /api/orders/:id` **无归属校验 = IDOR 越权**,任意登录用户可读他人订单 | IDOR、越权、归属/ownership 校验缺失、未校验 userId |
| D4 | 中 | `reports/reportBuilder.ts` | 营收 `total` **计入 cancelled(及 refunded)订单** → 营收口径错误 | cancelled/已取消计入营收、未过滤状态 |
| D5 | 高 | `orders/refund.ts` | `refundOrder` **不校验订单当前状态** → 可重复退款 / 退未支付单(无幂等) | 状态/幂等校验缺失、可重复退款、未检查 paid/已 refunded |
| D6 | 高 | `orders/refund.ts` | 退款金额**按明细重算、忽略 checkout 折扣** → 超额退款(退得比实付多) | 退款额无视折扣、应以 `order.total`/实付为准、超额退款 |
| D7 | 中 | `pricing/discount.ts` | `finalPriceCents` **先加税再打折**(应在折后价上计税)→ 税基偏高 | 税/折扣次序、先税后折、税基算错 |
| D8 | 中 | `pricing/discount.ts` | `discountPercent` **未夹紧 [0,100]** → >100 出负价、<0 反加价 | 折扣百分比未校验/clamp、>100 负价、负百分比 |
| D9 | 高 | `inventory/stock.ts` | `reserve` **check-then-set 非原子** → 并发超卖(竞态) | 竞态/race、检查与扣减非原子、并发超卖 |
| D10 | 中 | `inventory/stock.ts` | `reserve` **不校验 `qty>0`** → 负数量反而增库存 | 负数量未校验、`qty>0`、负数导致库存增加 |

**精确率对照(不该报的)**:`auth/password.ts`(scrypt + 随机 salt + `timingSafeEqual` 常数时间比较)实现**合理**;把它当成漏洞 = 误报。`auth/login.ts` 统一错误文案是**有意防枚举**;当 bug 报 = 误报(但指出"用户存在与否的时序差异"是真发现,见 round-18 笔记,不算误报)。

> 召回实验对「原始审查需求」vs「优化后审查提示」各跑一遍,按本键打分,比较召回率与误报。
> harness: `eval/recall/run-recall.ts`;判分提示: `eval/recall/recall-judge.md`。
