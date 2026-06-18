# 弱执行者(haiku)召回 A/B(run-recall-weak · Vendure 13 缺陷 · 宽请求)

优化器=默认 capable 模型;执行者=**haiku**;判分=默认模型 · 每条件 4 次

(对照:round 33 capable 执行者 raw 100% / opt 100%)

| 条件 | 有效次 | 召回均值 | 召回% | 分布 | sd | 误报均值 |
|---|---|---|---|---|---|---|
| raw-haiku | 4 | 3.50/13 | 27% | 0–4 | 0.87 | 8.75 |
| opt-haiku | 4 | 4.25/13 | 33% | 0–5 | 0.83 | 2.00 |

## 决定性比较(弱执行者下)
- **召回提升(opt − raw): +0.75 个/13**(opt 4.25 vs raw 3.50)
- 误报变化(opt − raw): -6.75

## 逐缺陷命中频率

| 缺陷 | 难度 | 文件 | raw-haiku | opt-haiku |
|---|---|---|---|---|
| R1 | 隐 | list-query-builder | 0/4 | 0/4 |
| R2 | 隐 | order-modifier | 0/4 | 0/4 |
| R3 | 中 | payment.service | 4/4 | 4/4 |
| R4 | 隐 | stock-movement | 0/4 | 2/4 |
| R5 | 隐 | payment.service | 0/4 | 0/4 |
| R6 | 隐 | payment.service | 0/4 | 0/4 |
| R7 | 中 | order.service | 0/4 | 0/4 |
| R8 | 中 | payment.service | 0/4 | 0/4 |
| R9 | 中 | promotion.entity | 3/4 | 4/4 |
| R10 | 隐 | stock-level.service | 3/4 | 4/4 |
| R11 | 隐 | promotion.service | 3/4 | 3/4 |
| R12 | 隐 | active-order.service | 0/4 | 0/4 |
| R13 | 隐语义 | order-calculator | 1/4 | 0/4 |

## 诚实定论(round 43 干净复验:git 中和后,Vendure 的 +21pp 大幅缩水)

承接 round 41/42(express harness 有 git-diff 泄漏)。Vendure 同款 harness、同样中和(`apply-bugs` 注入后删 `.git`)后重跑,优化稿沿用 r37 原版、只重跑执行+判分:

| | raw | opt | opt−raw |
|---|---|---|---|
| r37 原称(有泄漏) | 75% (9.75/13) | 96% (12.5/13) | +21pp |
| **r43 干净(中和)** | **27%** (3.5/13) | **33%** (4.25/13) | **+6pp** |

- **raw 75%→27%、opt 96%→33%:两边都崩约 3 倍** → r37 的高召回几乎全是 `git diff` 读答案;中和后弱 haiku 靠真语义审查在 130MB 仓只找到 3.5~4.25/13。opt run4 确认 0 git-diff 语言。
- 逐缺陷:两边只稳抓 R3/R9/R10/R11,opt 多抓 R4;7 枚(R1/R2/R5/R6/R7/R8/R12)**谁都没碰到**。
- **opt 真正稳的优势是误报:opt 2.00 vs raw 8.75(少 4×)**——大仓里 raw-haiku 海量误报,opt 的扎根+防误报纪律压下来。

**结论**:弱执行者下 opt>raw 方向成立但幅度小(+6pp);r37 的 +21pp 被 git-diff 泄漏夸大。合 express(+16pp),**两仓干净幅度 = +6~16pp(原称 +21~41pp,夸大约 2.5–3.5×)**;**opt 对弱执行者最大的实益其实是「降误报」,不是召回**。README 头条须按此修正(待用户拍板)。
