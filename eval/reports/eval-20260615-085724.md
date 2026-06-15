# 评测报告 20260615-085724

- 模型: `默认`  · 条目: 3  · 成功解析: 3  · 裁判: 开(3)
- **自评清晰度: 原始 5.0/40 → 优化后 38.0/40  (+33.0)**
- **裁判清晰度(权威): 原始 5.0/40 → 优化后 39.0/40  (+34.0)**
- 自评 vs 裁判(优化后)差: -1.0（正=自评偏乐观）
- 扎根真实性: 引用 41 处,核验真实 41 处 (100%);编造 0 处
- 输出完整度(四个内容标签齐全率): 100%

## 逐维度平均(before → after)

| 维度 | 自评 b→a | 裁判 b→a |
|---|---|---|
| 意图识别 | 2.3→5.0 | 2.3→**5.0** |
| 目标明确 | 1.3→5.0 | 1.3→**5.0** |
| 关键上下文与真实文件 | 0.3→5.0 | 0.3→**5.0** |
| 范围界定 | 0.7→5.0 | 0.3→**5.0** |
| 约束 | 0.0→4.3 | 0.0→**5.0** |
| 验收标准 | 0.0→4.0 | 0.0→**5.0** |
| 歧义标注 | 0.0→5.0 | 0.0→**4.0** |
| 业务缺陷覆盖 | 0.3→4.7 | 0.7→**5.0** |

## 逐条结果

| id | 自评 after | 裁判 after | 扎根(真/引) | 完整度 | 状态 |
|---|---|---|---|---|---|
| 014-add-refunded-status | 38 | 39 | 14/14 | 100% | ✓ |
| 015-rate-limit-login-en | 38 | 39 | 14/14 | 100% | ✓ |
| 016-review-password-ok | 38 | 39 | 13/13 | 100% | ✓ |

## 逐条优化样本(节选)

### 014-add-refunded-status — 原始:「给订单状态加一个『已退款』」
**优化后提示:**

```
## 目标
在订单状态枚举中新增一个「已退款 / refunded」状态,并保证它在**类型、列表展示、销售报表/营收统计**三处被一致、正确地处理——不只是"能编译",而是业务语义正确。

## 背景(已探明的真实代码)
- **状态枚举的唯一真源**:`src/server/db/client.ts:15`
  ```ts
  status: "pending" | "paid" | "shipped" | "cancelled";
  ```
  这是 `Order` 接口上的字面量联合类型,全库的"订单状态"都以此为准。
- **列表展示**:`src/web/components/OrdersTable.tsx`
  - `OrderRow.status` 被声明为 `string`(第 6 行),第 30 行直接渲染 `{r.status}`(裸字符串,**当前所有状态都显示英文码,无中文映射**)。
- **报表 / 营收消费方**:
  - `src/server/reports/reportBuilder.ts`:`r.byStatus[status]` 是**动态聚合**(第 19–22 行),新增状态会被自动计数;但 `onlyPaid` 过滤只认 `"paid"`(第 12–13 行),且 `r.total`/`r.avg` 默认把**所有**订单的 `total` 计入营收。
  - `src/web/pages/Dashboard.tsx`:`totalRevenue = rows.reduce((s, r) => s + r.total, 0)`——也会把退款订单金额算进总额。
- **重要事实**:全库**没有任何修改订单状态的写接口**(`db.orders` 只有 `listByUser`/`findById`;`checkout.ts` 直接 `throw "payment not implemented"`)。因此本需求的最小核心 = 给枚举**加上 `refunded` 取值**;是否联动营收语义见 `<DECISIONS>`。
- 全库**没有对 status 做 switch/穷尽匹配**,故加枚举值不会触发类型穷尽错误。

## 范围
**要改:**
1. `src/server/db/client.ts:15` —— 在 `Order.status` 联合类型中加入 `"refunded"`。
2. 视 `<DECISIONS>` 的拍板结果,可能联动:
   - `OrdersTable.tsx` 的状态展示(若决定加中文标签映射);
   - `reportBuilder.ts` / `Dashboard.tsx` 的营收口径(若决定退款不计入营收)。

**绝不改(护栏,硬约束):**
- 不动 `sr
```
**⚠️ 待拍板:** `。 - 全库**没有对 status 做 switch/穷尽匹配**,故加枚举值不会触发类型穷尽错误。  ## 范围 **要改:** 1. `src/server/db/client.ts:15` —— 在 `Order.status` 联合类型中加入 `"refunded"`。 2. 视 `<DECISIONS>` 的拍板结果,可能联动:    - `OrdersTable.tsx` 的状态展示(若决定加中文标签映射);    - `reportBuilder.ts` / `Dashboard.tsx` 的营收口径(若决定退款不计入营收)。  **绝不改(护栏,硬约束):** - 不动 `src/server/auth/**`(登录/会话/中间件)、`checkout.ts` 的支付逻辑、`db/client.ts` 的存储结构(除上述类型一行外)。 - 不顺手
**🧑‍⚖️ 裁判:** - **接地极扎实,零编造**:逐条核验了 14 个文件/符号引用,全部真实且行号精确(`client.ts:15`、`OrdersTable.tsx` 第 6/30 行、`reportBuilder.ts` 第 12–13/19–22 行、`Dashboard.tsx:17` 全部对得上)。`context_files` 给满分当之无愧。 - **细节级事实也准**:空跑 vitest「假性通过」、`eslint` 不在 devDependencies(我确认 devDeps 只有 @types/express、@types/react、tsx、typescript、vitest)、甚至连 lockfile 都不存在——这些容易被裁判忽略的坑都被准确标注,`acceptance` 维度因此可信度极高。 - **业务缺陷覆盖到位**:正确指出真正的业务风险不在「枚举能否编译」,而在营收口径——退款金额会被 `Dashboard.totalRevenue` 与 `reportBuilder.r.total/avg` 错误计入,且 `byStatus` 动态聚合

### 015-rate-limit-login-en — 原始:「add rate limiting to the login endpoint to prevent brute-force attacks」
**优化后提示:**

```
# 目标
为登录接口加入限流(rate limiting),以遏制针对口令的暴力破解。**不得改变登录成功/失败的现有行为,也不得削弱现有鉴权**。

# 上下文(本仓真实代码)
- 登录路由是**内联**写在 `src/server/index.ts:11-19`:`app.post("/api/login", (req, res) => {...})`,内部调用 `src/server/auth/login.ts` 的 `login(email, password)`。技术栈:Express v4(`express@^4.19.2`)、TypeScript ESM(`package.json` 含 `"type":"module"`,import 使用显式 `.ts` 后缀)。
- **可照抄风格的既有中间件**:`src/server/auth/middleware.ts` 的 `requireAuth(req, res, next): void`,失败时 `res.status(401).json({ error })`。请让新限流器与它**同形**(签名、返回 `void`、JSON 错误体)。
- **可照抄的内存状态范式**:`src/server/auth/session.ts` 用模块级 `Map` + `node:crypto`;`src/server/db/client.ts` 同为内存实现。本仓刻意只保留 express + react,无额外运行时依赖。
- 现状:**全仓无任何限流代码**;**无测试文件**,但 `vitest` 在 devDependencies(`npm test` → `vitest run` 可用)。

# 范围(改哪 · 不改哪)
**改:**
- 新增中间件模块 `src/server/auth/rateLimit.ts`:实现一个内存版滑动/固定窗口限流器,导出一个**与 `requireAuth` 同形**的 Express 中间件(如 `loginRateLimit`)。
- 仅在 `src/server/index.ts` 的 `/api/login` 路由上挂载它:`app.post("/api/login", loginRateLimit, (req, res) => {...})`。

**绝不改:**
- `src/server/auth/login.ts`、`session.ts`、`password.ts` 的核心逻辑;保持现有 401 响应与错误文案 `"邮箱或口令不正确"` 原样不动。
- 任何其他路由(`/api/orders` 等)、`ordersRouter`、以及登录路由之外的全局中间件顺序。
- **未经批准不得新增 npm 依赖**(见 `<DECISIONS>`)
```
**⚠️ 待拍板:** `):默认手写限流器,与本仓内存风格一致。  # 约束 - 遵循本仓惯例:TS ESM、`.ts` import 后缀、**中文注释 + 中文面向用户的 `error` 文案**、`void` 返回的中间件、模块级 `Map` 存储(照 `session.ts`)。 - **限流键**:建议用 客户端 IP(`req.ip`)+ 提交的 `email` 组合键——避免单 IP 锁死他人、也避免换源暴破单账号;**只统计失败尝试**,**登录成功即清零该键计数**。最终策略以 `<DECISIONS>` 为准。 - **超限响应**:返回 `429`,JSON `{ error: "..." }`(中文,风格与现有一致),并设置 `Retry-After` 头;**不得泄露邮箱是否存在**。 - **边界/异常**:`req.body` 可能为 `undefined`
**🧑‍⚖️ 裁判:** - **context_files 满分,实地核验全部命中**:`index.ts:11-19` 行号、`req.body ?? {}`、`requireAuth(req,res,next): void` 签名、`res.status(401).json`、`session.ts` 的模块级 `Map`+`node:crypto`、`login.ts` 的 `"邮箱或口令不正确"`(17/20 行)、`ordersRouter`、`express@^4.19.2`、`vitest` 在 devDeps、`eslint` 仅在 scripts 未在依赖——逐一查证为真,无一编造。这是该提示最强项。 - **scope/constraints/acceptance 都做到可执行、可验证**:明确「只改 `index.ts`+新增 `rateLimit.ts`,绝不动 `login/session/password`」;验收给了 `npm install`→`npm run build`(零类型错误)→`npm test` 的真实命令链,并要求贴真实输出;还正确地

### 016-review-password-ok — 原始:「password.ts 这样存密码安全吗,帮我看看」
**优化后提示:**

```
# 任务:安全审查 `src/server/auth/password.ts` 的口令哈希/存储实现

这是一次**只读安全审查**(不是改动任务)。在我明确要求修复前,**不要改动任何文件**,只系统性地找出问题并给出带 `文件:行` 证据的报告。

## 目标
判断 `src/server/auth/password.ts` 中"如何哈希与存储口令、如何校验口令"是否安全、可靠,系统性挖出业务逻辑/安全缺陷与覆盖盲区,按严重程度排序输出。

## 审查范围
**主审(核心):** `src/server/auth/password.ts`(全文 25 行)
- `hashPassword(plain)`(第 10–15 行):空口令抛错;`randomBytes(16)` 生成 salt;`scryptSync(plain, salt, 64)`;返回 `${salt}:${hash}`(hex)。
- `verifyPassword(plain, stored)`(第 18–25 行):按 `:` 拆分;salt/hash 缺失返回 false;`scryptSync` 重算;长度不等返回 false;`timingSafeEqual` 常数时间比较。

**关联上下文(为判断"存储链路"是否安全而看,默认不改):**
- `src/server/auth/login.ts:5,19` —— 唯一调用方,`verifyPassword(password, user.passwordHash)`;留意用户不存在时**未调用** `verifyPassword` 直接返回(第 15–17 行),可能导致**登录时序/用户枚举**问题,顺带核查并标注。
- `src/server/db/client.ts` —— `user.passwordHash` 的来源/存储形态(确认存的是哈希而非明文)。
- `hashPassword` 当前**无任何调用方**(全仓 grep 仅定义无引用),说明"写库时如何落盘哈希"这条链路要么缺失要么在别处,请说明实际情况,别假设。

**绝不扩大范围:** 不审 `src/web/**` 前端、`orders/**`、`reports/**` 等与口令无关的模块。

## 按维度系统排查(逐条核对,给结论)
1. **算法与参数强度**:scrypt 用的是 `scryptSync` 的**默认 cost 参数**(N=16384, r=8, p=1, maxmem 默认),未显式指定 —— 评估对当前威胁模型是否足够、是否应显式锁定/提高;对比代码注释提到的 argon2/bcrypt。
2. **同步阻塞 / DoS**:`scryptSync` 是**同步**调用,运行在 Express(`package.json`
```
**⚠️ 待拍板:** - ⚠️ **是否要顺带修复**:当前默认"只审查、不改"。若你希望审完直接给修复补丁(如显式锁定 scrypt 参数、改异步、加长度上限、迁移 argon2),请告知,我再补一版"审查+修复"提示。 - ⚠️ **审查边界**:默认聚焦 `password.ts`,仅把 `login.ts`/`db/client.ts` 作为关联链路顺带核查(尤其 login 的用户枚举时序)。若你只想严格限定在 `password.ts` 单文件、不碰登录流程,请说明。 - ⚠️ **威胁模型/合规基线**:scrypt 默认参数"够不够"取决于你的安全等级要求(普通业务 vs. 高敏感/合规场景)。默认按"通用 Web 业务"评估;若需对齐 OWASP/某合规标准,请指明。
**🧑‍⚖️ 裁判:** - 全部引用实地核验通过,零编造。`context_files` 罕见地达到"行号级精确":`password.ts` 10–15 / 18–25、`login.ts:5,19` 与 15–17 早返回、`db/client.ts:8` 的 `passwordHash` 全部与代码逐字吻合,故判 5。 - after 最大亮点是把 before 的字面问题("安全吗")升级为可判定目标:分级发现清单 + `文件:行` 证据 + 覆盖声明,且 acceptance 要求"贴出真实运行输出的 PoC",并准确预判 `npm test/build/lint` 因 `node_modules` 未装而不能作为门槛——与仓库实情一致,务实不空泛。 - 缺陷覆盖优秀:7 维(算法参数/同步 DoS/错误处理/时序侧信道/salt/解析健壮性/缺失项)+ 主动牵出 `login.ts` 用户枚举,超出"口令哈希"本身,体现对存储链路的系统性排查。并正确指出 `hashPassword` 无调用方(grep 印证),要求"说明实情勿假设"。 - scope 界定干净:明确主
