# 弱执行者(haiku)召回 A/B(run-recall-weak · Vendure 13 缺陷 · 宽请求)

优化器=默认 capable 模型;执行者=**haiku**;判分=默认模型 · 每条件 4 次

(对照:round 33 capable 执行者 raw 100% / opt 100%)

| 条件 | 有效次 | 召回均值 | 召回% | 分布 | sd | 误报均值 |
|---|---|---|---|---|---|---|
| raw-haiku | 4 | 9.75/13 | 75% | 0–13 | 5.07 | 7.75 |
| opt-haiku | 4 | 12.50/13 | 96% | 0–13 | 0.50 | 0.00 |

## 决定性比较(弱执行者下)
- **召回提升(opt − raw): +2.75 个/13**(opt 12.50 vs raw 9.75)
- 误报变化(opt − raw): -7.75

## 逐缺陷命中频率

| 缺陷 | 难度 | 文件 | raw-haiku | opt-haiku |
|---|---|---|---|---|
| R1 | 隐 | list-query-builder | 3/4 | 4/4 |
| R2 | 隐 | order-modifier | 3/4 | 4/4 |
| R3 | 中 | payment.service | 3/4 | 4/4 |
| R4 | 隐 | stock-movement | 3/4 | 4/4 |
| R5 | 隐 | payment.service | 3/4 | 4/4 |
| R6 | 隐 | payment.service | 3/4 | 3/4 |
| R7 | 中 | order.service | 2/4 | 3/4 |
| R8 | 中 | payment.service | 3/4 | 4/4 |
| R9 | 中 | promotion.entity | 4/4 | 4/4 |
| R10 | 隐 | stock-level.service | 3/4 | 4/4 |
| R11 | 隐 | promotion.service | 3/4 | 4/4 |
| R12 | 隐 | active-order.service | 3/4 | 4/4 |
| R13 | 隐语义 | order-calculator | 3/4 | 4/4 |

> 诚实定论待填:弱执行者下优化是否终于显出召回价值(opt>raw),还是连弱执行者也无差。
