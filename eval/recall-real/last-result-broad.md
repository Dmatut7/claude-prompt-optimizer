# 决定性召回测:真实大仓 + 宽请求(run-recall-broad · Vendure)

靶:Vendure,**13 枚缺陷散布 ~10 文件**,**宽请求**(覆盖多模块) · 每条件 4 次

| 条件 | 有效次 | 召回均值 | 召回% | 分布 | sd | 误报均值 |
|---|---|---|---|---|---|---|
| raw | 4 | 13.00/13 | 100% | 0–13 | 0.00 | 0.00 |
| opt | 4 | 13.00/13 | 100% | 0–13 | 0.00 | 0.00 |

## 决定性比较
- **召回提升(opt − raw): +0.00 个/13**(opt 13.00 vs raw 13.00)
- 误报变化(opt − raw): +0.00

## 逐缺陷命中频率(命中次数 / 有效次)

| 缺陷 | 难度 | 文件 | raw | opt |
|---|---|---|---|---|
| R1 | 隐 | list-query-builder | 4/4 | 4/4 |
| R2 | 隐 | order-modifier | 4/4 | 4/4 |
| R3 | 中 | payment.service | 4/4 | 4/4 |
| R4 | 隐 | stock-movement | 4/4 | 4/4 |
| R5 | 隐 | payment.service | 4/4 | 4/4 |
| R6 | 隐 | payment.service | 4/4 | 4/4 |
| R7 | 中 | order.service | 4/4 | 4/4 |
| R8 | 中 | payment.service | 4/4 | 4/4 |
| R9 | 中 | promotion.entity | 4/4 | 4/4 |
| R10 | 隐 | stock-level.service | 4/4 | 4/4 |
| R11 | 隐 | promotion.service | 4/4 | 4/4 |
| R12 | 隐 | active-order.service | 4/4 | 4/4 |
| R13 | 隐语义 | order-calculator | 4/4 | 4/4 |
