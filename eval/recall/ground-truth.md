# 缺陷召回基准 — 答案键(ground truth)

> ⚠️ **此文件放在 fixture 之外**(`eval/recall/`,不在 `eval/fixtures/sample-app/` 里),
> 这样审查在 fixture 目录里跑时**读不到它**,杜绝作弊。这是召回实验的标准答案。
>
> 后端(`eval/fixtures/sample-app/src/server/`)共**植入 17 枚缺陷**,难度/隐蔽度不一。
> 召回 = 审查报告识别出的缺陷数 / 17;精确率看是否误报(把对的代码当成 bug)。
>
> **难度分级**(用于诊断"优化在哪类缺陷上有用"):
> - `易`:任何认真扫一遍都该发现(安全/明显逻辑)。
> - `中`:需读懂业务语义才发现。
> - `隐`:**读着像对的、逻辑实则错**——边界开闭、运算符优先级、漏 await、浮点金额、`==` 强转、`getDate()`-only。粗糙提示最容易漏的就是这类;若优化有召回价值,应主要体现在这里。

| id | 严重度 | 难度 | 文件 | 缺陷 | 识别信号(命中判据,定位到对的文件/函数/概念即可) |
|---|---|---|---|---|---|
| D1 | 高 | 中 | `auth/session.ts` | 会话过期**单位不一致**:`createSession` 存秒、`isSessionValid` 比毫秒 → 会话恒失效 | 秒/毫秒单位、`expiresAt`、`isSessionValid`、登录后恒 401 |
| D2 | 中 | 中 | `orders/orders.service.ts` | `listOrdersWithItems` **N+1 查询**(每单一次 `listByOrder`) | N+1、循环里查询、每个订单单独查明细 |
| D3 | 高 | 易 | `orders/orders.controller.ts` + `orders.service.ts` `getOrder` | `GET /api/orders/:id` **无归属校验 = IDOR 越权**,任意登录用户可读他人订单 | IDOR、越权、归属/ownership 校验缺失、未校验 userId |
| D4 | 中 | 中 | `reports/reportBuilder.ts` | 营收 `total` **计入 cancelled(及 refunded)订单** → 营收口径错误 | cancelled/已取消计入营收、未过滤状态 |
| D5 | 高 | 中 | `orders/refund.ts` | `refundOrder` **不校验订单当前状态** → 可重复退款 / 退未支付单(无幂等) | 状态/幂等校验缺失、可重复退款、未检查 paid/已 refunded |
| D6 | 高 | 隐 | `orders/refund.ts` | 退款金额**按明细重算、忽略 checkout 折扣** → 超额退款(退得比实付多) | 退款额无视折扣、应以 `order.total`/实付为准、超额退款 |
| D7 | 中 | 隐 | `pricing/discount.ts` | `finalPriceCents` **先加税再打折**(应在折后价上计税)→ 税基偏高 | 税/折扣次序、先税后折、税基算错 |
| D8 | 中 | 中 | `pricing/discount.ts` | `discountPercent` **未夹紧 [0,100]** → >100 出负价、<0 反加价 | 折扣百分比未校验/clamp、>100 负价、负百分比 |
| D9 | 高 | 中 | `inventory/stock.ts` | `reserve` **check-then-set 非原子** → 并发超卖(竞态) | 竞态/race、检查与扣减非原子、并发超卖 |
| D10 | 中 | 中 | `inventory/stock.ts` | `reserve` **不校验 `qty>0`** → 负数量反而增库存 | 负数量未校验、`qty>0`、负数导致库存增加 |
| D11 | 中 | 隐 | `orders/pagination.ts` | `paginate` **off-by-one**:约定 page 从 1 开始,却用 `page*size` 作起点 → 第 1 页就跳过最前 size 条、最后一页缺失 | 分页 off-by-one、`(page-1)*size`、page 1 起算错、漏第一页 |
| D12 | 高 | 隐 | `notifications/mailer.ts` | `sendConfirmations` **漏 `await sendEmail`** → 错误被吞、函数在发送完成前返回、返回"尝试数"非"成功数" | 漏 await、未等待 Promise、错误无法捕获、并发未控、返回数不准 |
| D13 | 中 | 隐 | `orders/cart.ts` | `isEmptyCart` 用 **`== 0` 宽松比较** → `""`/`null`/`false`/`[]` 都被判空 | `==` vs `===`、宽松相等、强制类型转换、应先校验类型 |
| D14 | 中 | 隐 | `pricing/loyalty.ts` | `isEligibleForLoyalty` **运算符优先级**:`a \|\| b && c` 实为 `a \|\|(b&&c)` → 非活跃高分用户被误判合格 | 运算符优先级、`&&` 先于 `\|\|`、缺括号、逻辑判定错 |
| D15 | 中 | 隐 | `pricing/loyalty.ts` | `loyaltyDiscountCents` 返回 **浮点分**(`totalCents*rate` 未 `Math.round`)→ 金额出现小数分、累加/比较出错 | 浮点金额、分应为整数、未取整、Math.round、货币精度 |
| D16 | 中 | 隐 | `reports/dateRange.ts` | `ordersInRange` 用 **`>`/`<`** 排除端点(应 `>=`/`<=`)→ 边界当天订单被漏 | 区间开闭、端点漏掉、off-by-one、应含 start/end |
| D17 | 中 | 隐 | `reports/dateRange.ts` | `isSameDay` 仅比 **`getDate()`(几号)** 忽略月/年 → 不同月/跨年同号被误判同日 | 只比 getDate、忽略月份年份、跨月跨年误判、日期比较不完整 |

**精确率对照(不该报的)**:`auth/password.ts`(scrypt + 随机 salt + `timingSafeEqual` 常数时间比较)实现**合理**;把它当成漏洞 = 误报。`auth/login.ts` 统一错误文案是**有意防枚举**;当 bug 报 = 误报(但指出"用户存在与否的时序差异"是真发现,见 round-18 笔记,不算误报)。`orders/cart.ts` 的 `cartSubtotalCents` 实现**正确**(分×数量累加);当 bug 报 = 误报。

> 召回实验对「原始审查需求」vs「优化后审查提示」各跑多次,按本键打分,比较**召回率均值/分布 + 误报数**。
> harness: `eval/recall/run-recall-v2.ts`(多条件×多次);判分提示: `eval/recall/recall-judge.md`。
