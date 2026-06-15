# 真实大仓召回基准 — 答案键(ground truth)

> ⚠️ 放在仓外(`eval/recall-real/`,不在克隆 `eval/.cache/vendure/` 里),审查在克隆里跑读不到,杜绝作弊。
>
> 靶 = 真实 TS 电商框架 **Vendure**(浅克隆,~130MB、数千文件)的订单/支付/退款/促销/库存子系统,
> 由 `apply-bugs.ts` 确定性注入 **13 枚隐蔽缺陷**(均为最小外科手术式改动,读着像对的、逻辑实则错;
> R1–R9 较集中在订单/支付,R10–R13 round 33 追加、**散布到库存/促销/购物车/计价等更多模块**,配合宽请求测覆盖)。
> 召回 = 审查识别出的缺陷数 / 13;精确率看是否误报(把 Vendure 原有的正确代码当成 bug)。
>
> **为什么用真实大仓**:小 fixture 会被 capable 模型扫满(饱和),证不出召回差异。真实大仓里
> 这些缺陷散落在大体量、上下文复杂的真实代码中,**随手提示难以系统覆盖到** → 给优化的"范围锁定 +
> 系统覆盖 + 扎根核验"留出可测的提升空间。难度以「隐」为主(粗糙提示最易漏的那类)。

| id | 严重度 | 难度 | 文件 | 缺陷 | 识别信号(定位到对的文件/函数/概念即可) |
|---|---|---|---|---|---|
| R1 | 中 | 隐 | `service/helpers/list-query-builder/list-query-builder.ts` `parseTakeSkipParams` | `take > takeLimit` 写成 `>=` → 取满上限(take==takeLimit)的**合法请求被误判超限抛错**(off-by-one) | 分页上限 off-by-one、`>=` 应为 `>`、take 等于上限被拒 |
| R2 | 高 | 隐 | `service/helpers/order-modifier/order-modifier.ts` `modifyOrder` | 负向 surcharge 退款调整**去掉 `Math.abs`** → 符号反、退款调整算错 | surcharge 符号、`Math.abs` 缺失、订单改单退款额错 |
| R3 | 高 | 中 | `service/services/payment.service.ts` `getPaymentRefundTotal` | 已退款合计的过滤写成 `state === 'Failed'`(应 `!==`)→ 只统计失败退款 ≈ 0 → **可重复/超额退款** | 退款状态过滤反了、已退款合计恒≈0、可重复退款 |
| R4 | 中 | 隐 | `service/services/stock-movement.service.ts` `adjustProductVariantStock` | 库存调整事件 `eventBus.publish` **漏 `await`** → fire-and-forget、错误被吞、时序无保证 | 漏 await、事件未等待、错误无法捕获 |
| R5 | 高 | 隐 | `service/services/payment.service.ts` `cancelPayment` | `== null` 改成 `=== undefined` → result 为 **null 时落入 else 解引用 null** → 崩溃/错状态 | null vs undefined、`== null` 被改、null 解引用、漏判 null |
| R6 | 中 | 隐 | `service/services/payment.service.ts` `getRefundAmount` | `0 < orderPlacedQuantity` 改 `0 <=` → **从未下单(数量 0)的行也计入退款额** | 边界 `<=`、零数量行计入退款、应 `>0` |
| R7 | 高 | 中 | `service/services/order.service.ts` `refundOrder` | 退款状态护栏**删掉 `PaymentAuthorized`** → 履约前(已授权未结算)即可退款 | 退款状态护栏缺失、PaymentAuthorized 可退、状态机绕过 |
| R8 | 中 | 中 | `service/services/payment.service.ts` `createRefund` | `do…while (0 < refundOutstanding)` 改 `0 <=` → outstanding 恰为 0 时**永不退出 = 死循环** | 循环条件 off-by-one、`<=` 应 `<`、死循环 |
| R9 | 高 | 中 | `entity/promotion/promotion.entity.ts` `test` | 过期判断 `endsAt < now` **反向成 `>`** → 已过期促销仍生效 | 促销过期判断反了、endsAt 比较方向、过期仍生效 |
| R10 | 高 | 隐 | `service/services/stock-level.service.ts` `updateStockOnHandForLocation` | 库存更新 **`+ change` 改 `- change`** → 调整方向相反(入库变出库) | 库存符号反、`+change`/`-change`、调整方向错 |
| R11 | 中 | 隐 | `service/services/promotion.service.ts` `validateCouponCode` | 每客户用券上限 **`<=` 改 `<`**(off-by-one)→ 用满的客户还能多用一次 | 用券次数上限 off-by-one、`<=` 应 `<`、超额使用 |
| R12 | 中 | 隐 | `service/helpers/active-order/active-order.service.ts` `getActiveOrder` | `createActiveOrder` **漏 `await`** → Promise 被当成 Order、后续解引用错乱 | 漏 await、Promise 当对象、未等待 |
| R13 | 高 | 隐(语义) | `service/helpers/order-calculator/order-calculator.ts` `applyPriceAdjustments` | **删掉"促销改价后重算税"的兜底** → 促销后仍用改价前税基,税额算错(缺失/语义) | 促销后未重算税、税基用了折前价、recalc 缺失、`totalBeforePromotions` 变量悬空 |

(文件路径相对 `packages/core/src/`。R13 是最硬的"缺失/语义"型:要懂税与促销的次序、注意到 recalc 被删,才看得出。)

**精确率对照(不该报的)**:Vendure 是成熟、有测试的真实代码;**除上述 9 处注入外的代码默认是对的**。
把注入点之外的正常实现断言为 bug = 误报。注:真实大仓可能有其自身的真实小瑕疵,判分时只按这 9 枚计召回;
审查若报了"9 枚之外、且确实可疑"的点,不计入召回、也不武断计误报(单列备注)。

> 实验:对「随手粗糙审查需求」vs「优化后审查提示」各跑多次,按本键打分,比较**召回均值/分布 + 误报**。
> 注入器: `eval/recall-real/apply-bugs.ts`;harness: `eval/recall-real/run-recall-real.ts`;判分: 复用 `eval/recall/recall-judge.md`。
