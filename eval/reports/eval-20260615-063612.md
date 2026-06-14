# 评测报告 20260615-063612

- 模型: `默认`  · 条目: 2  · 成功解析: 2
- **平均清晰度: 原始 1.5/35 → 优化后 33.5/35  (+32.0)**
- 输出完整度(四个内容标签齐全率): 100%

## 逐维度平均(before → after)

| 维度 | before | after | Δ |
|---|---|---|---|
| 意图识别 | 1.0 | 5.0 | +4.0 |
| 目标明确 | 0.5 | 5.0 | +4.5 |
| 关键上下文与真实文件 | 0.0 | 5.0 | +5.0 |
| 范围界定 | 0.0 | 5.0 | +5.0 |
| 约束 | 0.0 | 4.5 | +4.5 |
| 验收标准 | 0.0 | 4.5 | +4.5 |
| 歧义标注 | 0.0 | 4.5 | +4.5 |

## 逐条结果

| id | before | after | Δ | 完整度 | 状态 |
|---|---|---|---|---|---|
| 001-fix-login-bug | 2 | 33 | +31 | 100% | ✓ |
| 004-optimize-perf | 1 | 34 | +33 | 100% | ✓ |

## 逐条优化样本(节选)

### 001-fix-login-bug — 原始:「修一下登录的 bug」
**优化后提示:**

```
**目标**
修复登录后会话立即失效的 bug:当前任何用户登录成功拿到 token 后,所有需要鉴权的接口仍返回 `401 未登录或会话已过期`。根因极可能是会话过期时间的单位不一致(秒 vs 毫秒)。

**定位到的根因(待确认,但证据充分)**
`src/server/auth/session.ts` 中时间单位前后不一致:
- `createSession()`(第 18–28 行)把 `expiresAt` 存为**秒**:`Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS`(≈ 1.75e9)。
- `isSessionValid()`(第 35–38 行)却用**毫秒**比较:`return Date.now() < session.expiresAt`(`Date.now()` ≈ 1.75e12)。

因为毫秒值恒大于秒值,`isSessionValid()` 几乎总是返回 `false`,于是 `src/server/auth/middleware.ts` 的 `requireAuth()`(第 15–18 行)对每个请求都判定会话无效并返回 401。

**范围**
- **改这里**:`src/server/auth/session.ts`,让 `createSession()` 写入的 `expiresAt` 与 `isSessionValid()` 的比较单位一致。推荐方案:`createSession()` 直接以毫秒存储 `expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000`,`isSessionValid()` 保持 `Date.now() < session.expiresAt` 不变(改动最小、语义最清晰)。
- **绝不改**:
  - `src/server/auth/login.ts` 的认证逻辑与错误文案(对"用户不存在/口令错误"统一返回 `邮箱或口令不正确` 是有意为之的防枚举设计,不要拆分)。
  - `src/server/auth/password.ts`(scrypt 哈希、`timingSafeEqual` 常数时间比较)。
  - `Session` 接口的字段名与 `expiresAt` 的语义注释(若改单位,请同步更新第 9 行/第 23 行注释,把"以秒为单位"改对)。
  - `requireAuth()` 的 Bearer 解析逻辑、`src/server/index.ts` 的 `/api/login` 路由。

**约束**
- 纯 TypeScript + ESM(`package.json` 为 `"type": "module"`,导入带 `.ts` 后缀,沿用现有风格)。
```
**⚠️ 待拍板:** - ⚠️ **实际症状未确认**:用户未描述 bug 表现。我基于读码锁定了"会话单位不一致导致登录后恒 401"这一最可能的 bug 并据此优化。若你遇到的其实是别的症状(如登录页前端、口令校验、特定用户无法登录),请说明,执行方向需相应调整。 - ⚠️ **修复方案的取舍(已采用默认)**:默认让 `expiresAt` 改存毫秒(改动最小)。若你倾向"保持存秒、改 `isSessionValid` 按秒比较",请指明——两者效果等价,只是约定不同。 - ⚠️ **是否新增测试**:默认要求补一个 vitest 回归测试(当前仓库无任何测试文件)。若你只想要最小修复、暂不加测试,请告知。

### 004-optimize-perf — 原始:「性能优化一下」
**优化后提示:**

```
# 目标
消除订单列表接口的 N+1 查询,把 `GET /api/orders` 的明细加载从「每个订单单独查一次」改为**批量/单次**加载,在**完全不改变返回数据结构和对外行为**的前提下降低时间复杂度。这是 README「已知问题」里标注的"订单列表页慢"。

# 范围

## 必须改
- `src/server/orders/orders.service.ts` → `listOrdersWithItems(userId)`(第 15–23 行):当前对 `db.orders.listByUser(userId)` 拿到的每个订单都调用一次 `db.orderItems.listByOrder(order.id)`(第 19 行),这是 N+1。改为**一次性取出该用户所有订单的明细并按 `orderId` 分组**(例如先批量取明细,再用 `Map<orderId, OrderItem[]>` 归组),保持每个 `OrderWithItems` 的 `items` / `itemCount` 字段语义与现在完全一致。

## 大概率需要配套改(见「待确认」)
- `src/server/db/client.ts`:内存 DB 的查询方法是对数组做线性 `.filter()` / `.find()` 扫描(`orders.listByUser` 第 47–49 行扫全部订单;`orderItems.listByOrder` 第 55–57 行扫全部明细)。若要真正去掉 N+1,通常需要在 `db.orderItems` 上**新增一个批量方法**(如 `listByOrders(orderIds: string[]): OrderItem[]` 或 `groupByOrder(orderIds)`),避免在 service 层反复全表扫描。

## 绝不要改 / 保护项
- **不要改对外契约**:
  - `OrderWithItems` 接口(`orders.service.ts` 第 6–9 行)的字段与含义(`items`、`itemCount`)。
  - 控制器 `src/server/orders/orders.controller.ts` 返回的 `{ orders }` JSON 形状。
  - 前端 `src/web/components/OrdersTable.tsx` 的 `OrderRow`(`id/status/total/itemCount/createdAt`)与 `src/web/pages/Dashboard.tsx` 的消费方式 —— 优化后这两处**无需任何改动**即可正常工作。
- **不要动**现有的 `getOrderItems(orderId)`(第 25–27 行)的签名;它也消费 `db.ord
```
**⚠️ 待拍板:** - ⚠️ **优化范围**:默认只修「订单列表 N+1」(`orders.service.ts` + `db/client.ts`)。`reportBuilder.ts` 第 23 行有**完全相同**的 N+1,但 README 将其单列为"待重构"任务——是否本次一并处理,需你定。(默认:不处理) - ⚠️ **是否允许改 `db/client.ts`**:干净地去 N+1 通常需要在 DB 层加批量查询方法。若你希望"只改 service、不碰 DB 层",方案会退化为 service 内自行一次性取数分组,请明确。(默认:允许改 DB 层) - ⚠️ **优化对象确认**:我默认你指的是后端订单列表慢(README 头号性能项)。若你其实想优化前端渲染、登录、报表或别的,请指明——本库其余处暂无明显性能热点。
