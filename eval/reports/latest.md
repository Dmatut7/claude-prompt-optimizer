# 评测报告 20260615-093230

- 模型: `默认`  · 条目: 16  · 成功解析: 16  · 裁判: 开(16)
- **自评清晰度: 原始 3.9/40 → 优化后 37.7/40  (+33.8)**
- **裁判清晰度(权威): 原始 3.6/40 → 优化后 39.2/40  (+35.6)**
- 自评 vs 裁判(优化后)差: -1.5（正=自评偏乐观）
- 扎根真实性: 引用 267 处,核验真实 267 处 (100%);编造 0 处
- 输出完整度(四个内容标签齐全率): 100%

## 逐维度平均(before → after)

| 维度 | 自评 b→a | 裁判 b→a |
|---|---|---|
| 意图识别 | 2.0→4.8 | 1.8→**5.0** |
| 目标明确 | 1.1→4.6 | 0.9→**4.9** |
| 关键上下文与真实文件 | 0.2→5.0 | 0.3→**4.9** |
| 范围界定 | 0.3→4.9 | 0.3→**5.0** |
| 约束 | 0.1→4.6 | 0.0→**4.9** |
| 验收标准 | 0.0→4.4 | 0.0→**4.9** |
| 歧义标注 | 0.0→4.9 | 0.0→**4.9** |
| 业务缺陷覆盖 | 0.4→4.6 | 0.4→**4.6** |

## 逐条结果

| id | 自评 after | 裁判 after | 扎根(真/引) | 完整度 | 状态 |
|---|---|---|---|---|---|
| 001-fix-login-bug | 39 | 39 | 18/18 | 100% | ✓ |
| 002-make-page-prettier | 37 | 39 | 18/18 | 100% | ✓ |
| 003-add-export | 36 | 39 | 22/22 | 100% | ✓ |
| 004-optimize-perf | 38 | 38 | 21/21 | 100% | ✓ |
| 005-refactor | 38 | 39 | 10/10 | 100% | ✓ |
| 006-write-test | 38 | 40 | 17/17 | 100% | ✓ |
| 007-dark-mode | 37 | 38 | 20/20 | 100% | ✓ |
| 008-integrate-payment | 37 | 40 | 15/15 | 100% | ✓ |
| 009-cleanup-old-data | 35 | 38 | 19/19 | 100% | ✓ |
| 010-upgrade-deps | 39 | 39 | 12/12 | 100% | ✓ |
| 011-review-orders | 38 | 39 | 21/21 | 100% | ✓ |
| 012-review-auth-security | 39 | 40 | 20/20 | 100% | ✓ |
| 013-review-report-fn | 39 | 39 | 13/13 | 100% | ✓ |
| 014-add-refunded-status | 38 | 40 | 12/12 | 100% | ✓ |
| 015-rate-limit-login-en | 39 | 40 | 16/16 | 100% | ✓ |
| 016-review-password-ok | 36 | 40 | 13/13 | 100% | ✓ |

## 逐条优化样本(节选)

### 001-fix-login-bug — 原始:「修一下登录的 bug」
**优化后提示:**

```
# 任务:修复登录会话「签发后立即失效」的 bug

## 目标
登录成功后签发的会话当前**一拿到就被判为过期**,导致用户带着刚拿到的 token 访问受保护接口时被 `requireAuth` 拦截返回 401。修复后:新会话在 24 小时有效期内应被判定为有效,过期会话仍被判定为无效。

## 根因(已定位,执行前请先复现确认)
单位不一致,集中在 `src/server/auth/session.ts`:
- `createSession()`(约 `session.ts:24`)把 `expiresAt` 以**秒**记录:`Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS`。
- `isSessionValid()`(约 `session.ts:37`)却用**毫秒**比较:`return Date.now() < session.expiresAt;`。
- `Date.now()`(毫秒,≈1.75e12)恒大于 `expiresAt`(秒,≈1.75e9),故 `isSessionValid` **永远返回 false** → `src/server/auth/middleware.ts:15` 的 `requireAuth` 永远走 401 分支。

调用链:`POST /api/login`(`src/server/index.ts:11`)→ `login()`(`src/server/auth/login.ts:14`)→ `createSession()`;受保护请求 → `requireAuth()`(`middleware.ts`)→ `getSession()` + `isSessionValid()`。

## 范围
**改这里(二选一,见 `<DECISIONS>`)**:只在 `src/server/auth/session.ts` 内统一时间单位——
- 方案 A:`createSession` 改为以毫秒记录 `expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000`,`isSessionValid` 保持 `Date.now() < session.expiresAt`;或
- 方案 B:`isSessionValid` 改为 `Math.floor(Date.now() / 1000) < session.expiresAt`,`createSession` 保持秒。
同步修正 `session.ts` 内关于单位的注释/`Session.expiresAt` 文档,使其与实现一致。

**绝不改**:
- `src/server/auth/password.ts`(scrypt/timingSafeEqua
```
**⚠️ 待拍板:** `)**:只在 `src/server/auth/session.ts` 内统一时间单位—— - 方案 A:`createSession` 改为以毫秒记录 `expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000`,`isSessionValid` 保持 `Date.now() < session.expiresAt`;或 - 方案 B:`isSessionValid` 改为 `Math.floor(Date.now() / 1000) < session.expiresAt`,`createSession` 保持秒。 同步修正 `session.ts` 内关于单位的注释/`Session.expiresAt` 文档,使其与实现一致。  **绝不改**: - `src/server/auth/password.ts`(
**🧑‍⚖️ 裁判:** - 扎根性满分:实地核验全部 18 处引用(7 文件 + 11 符号/路由)均真实存在,且行号精准——`login.ts:14` 的 `login()`、`index.ts:11` 的 `POST /api/login`、`session.ts:24` 的 `expiresAt` 赋值(秒)、`session.ts:37` 的 `Date.now() < session.expiresAt`(毫秒比较)、`middleware.ts:15` 的 401 分支全部对得上。无任何编造。 - 根因诊断正确且可证伪:`createSession` 以秒(`Math.floor(Date.now()/1000)+TTL`)记录、`isSessionValid` 以毫秒比较,`Date.now()`(~1.75e12)恒大于秒级 `expiresAt`(~1.75e9)→ 新会话恒判过期 → `requireAuth` 恒 401。这是仓内真实植入的坑,优化器准确命中。 - acceptance 维度是亮点:核实出 `node_modules` 未安装、`lint` 脚

### 002-make-page-prettier — 原始:「把这个页面弄好看点」
**优化后提示:**

```
**目标**
打磨 Acme Orders 仪表盘页面的**视觉表现**,让它更精致、更易读、更有层次——纯样式优化,不改任何数据/业务行为。

**待美化的真实页面(仓内只有这一个页面)**
- `src/web/pages/Dashboard.tsx` —— `Dashboard({ token })`:渲染 `<h1>仪表盘</h1>`(裸标题)、一行摘要(`共 {rows.length} 笔订单 · 总额 ¥{totalRevenue}`,用了 `theme.colors.textMuted`)、以及 `<OrdersTable rows={rows} />`。外层 `div` 用内联样式 `theme.colors.bg/text` + `theme.space(6)`。
- `src/web/components/OrdersTable.tsx` —— `OrdersTable({ rows })`:朴素 `<table>`(`thead/tbody`),列为 `订单号 / 状态 / 金额 / 件数`;内联样式,行用 `borderBottom: theme.colors.border`,内边距 `theme.space(2)`;**状态列直接渲染原始字符串 `r.status`**,无 hover、无卡片、无徽章。
- `src/web/theme/theme.ts` —— `theme`(`as const`):`colors { bg, surface, text, textMuted, primary, border, danger }`、`radius { sm, md }`、`space(n) => n*4 px`。**注意:`surface` / `primary` / `radius` / `danger` 这几个 token 当前在页面/表格里完全没被用到**——优先复用它们,而不是硬编码新色值。

**范围**
- **改这里**:`Dashboard.tsx`、`OrdersTable.tsx` 的视觉样式;**如需新色值/圆角,优先扩展 `theme.ts` 并以新增 token 的方式提供**(见约束)。
- **绝不改**:
  - 数据流与逻辑——`useEffect` 里的 `fetch("/api/orders")`、`setRows`、`totalRevenue` 的计算、`OrderRow` 接口及其字段、`/api/orders` 契约。
  - 任何 `src/server/**` 代码。
  - 不夹带功能(暗黑模式 / 导出 / 排序 / 筛选)——这些是 README 里独立的 TODO,不属于"弄好看"(除非 DECISION 2 选了放开)。
  - 不顺手重构无关代码。

**约束(从本仓现有
```
**⚠️ 待拍板:** - ⚠️ **"好看"的判定标准 / 设计方向**(主观,需你拍板):   - **A. 现代极简(推荐默认)** —— 大留白、克制用色、卡片化、清晰字号层级。理由:契合现有干净的 token,风险最低、最普适地"显得好看"。   - B. 品牌强调 —— 重用 `primary` 蓝、强调色块/标题,视觉更有个性。   - C. 信息密度优先 —— 更紧凑的表格、更多一屏信息,适合后台重数据场景。 - ⚠️ **美化范围边界**(需你拍板):   - **A. 仅纯视觉打磨 Dashboard + OrdersTable(推荐默认)**。理由:README 把暗黑模式/导出/排序列为**独立 TODO**,"弄好看"不应夹带功能、扩大改动面。   - B. 视觉打磨 + 顺带做暗黑模式切换(需同时扩展 `theme.ts` 的 dark 主题与切换机制,改动显著
**🧑‍⚖️ 裁判:** - 扎根真实率 100%:Dashboard.tsx / OrdersTable.tsx / theme.ts 三处文件及其内部符号(`Dashboard({token})`、`OrdersTable({rows})`、`OrderRow` 字段、所有 theme token、`totalRevenue`、`/api/orders` fetch)逐一核验均存在且描述精确,无任何编造路径/符号。 - 最亮点:正确识别出 `surface`/`primary`/`radius`/`danger` 四个 token 当前在页面/表格里完全未被使用,并据此要求"优先复用而非硬编码新色值"——这是真正的代码库感知,我实地核对 Dashboard 仅用 bg/text/textMuted/space,OrdersTable 仅用 text/border/space,完全吻合。 - acceptance 维度极强且精准:`npm run build` = `tsc -p tsconfig.json`(tsconfig 确为 noEmit 严格模式),并明确警告**不要用 

### 003-add-export — 原始:「加个导出功能」
**优化后提示:**

```
为订单管理应用「acme-orders」新增**订单导出**功能:在仪表盘订单列表上加一个「导出 CSV」按钮,把当前用户的订单导出为文件下载。

## 目标
让登录用户在仪表盘上一键把自己的订单列表导出为 CSV 文件下载;CSV 内容正确、可在 Excel 中无乱码打开、字段转义无误,且**只包含当前登录用户的订单**。

## 背景(真实代码)
- 前端列表组件:`src/web/components/OrdersTable.tsx` —— 顶部注释已明确写「没有导出按钮」;它通过 `OrderRow` 接口渲染 `{ id, status, total, itemCount, createdAt }`。
- 前端页面:`src/web/pages/Dashboard.tsx` —— `useEffect` 里 `fetch("/api/orders")` 拿到 `rows: OrderRow[]` 并渲染 `<OrdersTable rows={rows} />`,同处已算出 `totalRevenue`。**这些 rows 已按当前 token 的用户作用域过滤**,是客户端导出的现成数据源。
- 后端列表接口:`src/server/orders/orders.controller.ts` 的 `GET /api/orders`(经 `requireAuth`)→ `listOrdersWithItems(req.userId!)`(`src/server/orders/orders.service.ts`),已正确按 `req.userId` 作用域。
- 样式约定:全项目用内联样式 + `src/web/theme/theme.ts` 的 `theme.colors.*` / `theme.space(n)`(见 Dashboard/OrdersTable 写法),无 CSS 框架。
- ⚠️ 反例(别照抄):同文件的 `GET /api/orders/:id` → `getOrder(id)` **未校验订单归属**(潜在越权 IDOR)。**导出绝不可重蹈此覆辙**——必须按当前用户作用域。

## 范围
**改这里(默认方案 = 前端纯客户端导出,见 DECISIONS):**
- `src/web/pages/Dashboard.tsx`:在标题/统计行附近加一个「导出 CSV」按钮(沿用 `theme` 内联样式),点击时从已有 `rows` 生成 CSV 并触发浏览器下载。
- 新增一个纯函数 CSV 序列化工具(建议 `src/web/lib/exportCsv.ts` 或就近放置),**不与 UI 耦合**,便于单测;Dashboard 调用它。

**绝不改:**
- `src/server/**`(默认前端方案下,后端零改
```
**⚠️ 待拍板:** - ⚠️ **导出对象 + 格式**:A) 订单列表导出为 **CSV**(列表级字段,零新依赖)/ B) 同样列表但导出 **Excel `.xlsx`**(需新增 `xlsx` 等依赖)/ C) 导出**销售报表**(基于 `reportBuilder.ts` 的汇总,而非逐单)。**推荐 A**——契合 `OrdersTable` "缺导出按钮"的注释、零依赖、最快交付;需要含订单明细行项目时再考虑走后端。 - ⚠️ **实现位置**:A) **前端纯客户端**从已加载 `rows` 生成下载(改 `Dashboard.tsx`,零后端改动、无越权风险)/ B) **后端新增** `GET /api/orders/export`(经 `requireAuth`、按 `req.userId` 作用域,可包含订单明细 `OrderItem`,更完整但改动更大)。*
**🧑‍⚖️ 裁判:** - 扎根性极强:22 处文件/符号引用全部实地核验为真,零编造。`OrderRow` 字段、`OrdersTable` 的"没有导出按钮"注释、`listOrdersWithItems(req.userId!)` 的用户作用域链路均逐行对上。 - 缺陷覆盖是亮点:不仅给出 CSV 正确性分支(逗号/引号/换行转义、空列表保留表头、金额/时间格式化),还主动加了 **CSV 公式注入防护** 与 **UTF-8 BOM 防乱码**,并把"只导当前用户订单"作为首尾硬约束——精准复用了同文件 `/api/orders/:id` 的 IDOR 反例。ASSUMPTIONS 还正确记录了 session 时间单位 bug、IDOR、N+1 三处旁证缺陷且明确"只记录不处理",范围纪律好。 - DECISIONS 成色高:两个真正改变实现的拍板项(导出对象/格式 A/B/C;前端客户端 vs 后端接口 A/B),各带推荐默认+理由,且默认值与"客户端 rows 已按用户过滤、零依赖"的事实一致。ambiguity 维度实至名归。 - 验收可执行且有"避坑智慧":明确指

### 004-optimize-perf — 原始:「性能优化一下」
**优化后提示:**

```
**目标**
消除订单列表接口的 N+1 查询,降低 `GET /api/orders` 的查询次数与耗时,**且不改变任何对外行为**(响应结构、字段、排序)。这是本仓 README 明确标注的"订单列表页慢"问题,根因在 `src/server/orders/orders.service.ts` 的 `listOrdersWithItems()`:对每个订单各查一次明细。

**范围(改哪 · 不改哪)**
- 改:`src/server/orders/orders.service.ts` 的 `listOrdersWithItems(userId)`(第 15–23 行)。当前 `for` 循环里逐单调用 `db.orderItems.listByOrder(order.id)` —— 把它改成"一次取齐 + 内存按 orderId 分组",使明细查询次数与订单数**无关**(从 O(订单数) 降到常数)。
- 保持不变(硬禁区):
  - `OrderWithItems` 的结构(`...order, items, itemCount`)与 `getOrderItems`、`getOrder` 的签名/行为。
  - `src/server/orders/orders.controller.ts` 中 `GET /api/orders` 返回 `{ orders }` 的形状、字段、**订单顺序**(沿用 `db.orders.listByUser` 的返回顺序)。
  - `src/server/db/client.ts` 中**现有方法的签名**(`db.orders.*` / `db.orderItems.listByOrder` 被 auth/reports 等共享,不得改其签名或语义)。新增方法可以,但只能是**追加**(见决策 B)。
  - 前端 `src/web/pages/Dashboard.tsx` / `components/OrdersTable.tsx` 的消费方式(它们依赖每行的 `itemCount`)。
- 不顺手做:不重构 `reportBuilder.ts`、不改鉴权、不改前端、不动 `checkout.ts`。发现的无关问题写进总结,不动手。

**约束(贴合本库)**
- ESM + NodeNext:本仓 import **带显式 `.ts` 扩展名**(如 `from "../db/client.ts"`),新代码必须沿用这一写法。
- TypeScript `strict` 已开;不得引入 `any`(`reportBuilder.ts` 的 `any` 是历史遗留,别学)。
- **不新增任何依赖**:现有 deps 仅 `express`/`react`/`react-dom`,devDeps 仅 `
```
**⚠️ 待拍板:** ` 的 A/B 选择):一次性取到该用户全部订单的明细,在内存中按 `orderId` 用 `Map` 分组,再组装 `items` 与 `itemCount`。 3. `grep` 全仓 `listOrdersWithItems`、`db.orderItems` 的调用点,确认无遗漏、无签名不一致。 4. 自检分支:见验收标准逐条核对。  **验收标准(注意:本仓当前未安装依赖、且无任何测试文件)** - 先 `npm install`(仓库无 `node_modules`、无 lockfile,任何脚本在此之前都跑不起来)。 - `npm run build`(= `tsc -p tsconfig.json`,`noEmit` 类型检查)必须零错误。贴真实输出。 - **新增一个 vitest 测试**(本仓现无测试;`vitest` 已在 devDeps),建
**🧑‍⚖️ 裁判:** - 扎根真实率 100%:抽查的全部 21 处文件/符号/行号均与代码库逐字符吻合(`orders.service.ts:15-23` 的 N+1、`reportBuilder.ts:23` 的同款 N+1、`{ orders }` 响应形状、`itemCount` 前端依赖、`db.*` 共享方法签名)。无任何编造,`context_files` 给满分。 - 验收命令的真实性校验是本产出的高光:正确指出仓库无 `node_modules`/lockfile 须先 `npm install`、无任何测试文件须"新增"vitest、且 `npm run lint`(`eslint src`)因 `eslint` 不在 deps 而跑不起来。这三点全部经我实地核验属实,是优化器真正"探查过仓库"而非套模板的硬证据。 - `ambiguity_flagging` 给 5:DECISIONS 的两个决策(优化范围 A/B/C、批量化在哪一层 A/B)都带成形选项 + 推荐默认,且都是真正改变实现/爆炸半径的关键抉择(改不改 `db/client.ts` 共享文件)

### 005-refactor — 原始:「重构这块代码,太乱了」
**优化后提示:**

```
# 任务:对 `buildSalesReport` 做**行为保持型**重构(只整理结构,不改外部行为)

## 目标
重构 `src/server/reports/reportBuilder.ts` 中的 `buildSalesReport(userId, opt)`,消除其混乱写法(`var`、单字母变量 `d/r/it`、满屏 `: any`、`==`/`!=` 松散比较、逻辑揉成一团),改成清晰、强类型、易读的实现,**且对外可观察行为与返回结果与现状逐位一致**(这是重构,不是改功能/修 bug)。

## 范围
- **改这里**:仅 `src/server/reports/reportBuilder.ts`(`buildSalesReport` 函数体)。
- **绝不改**:
  - `src/server/db/client.ts` 及其 `db` API(`db.orders.listByUser`、`db.orderItems.listByOrder` 等)和 `Order`/`OrderItem` 类型——只复用,不改签名。
  - `buildSalesReport` 的**函数签名与返回对象的键名**(当前为 `{ total, cnt, byStatus, items, avg }`)——视为对外契约保持不变(除非 DECISIONS 第 2 项选 B)。
  - 任何其它文件;不顺手重构邻近代码。

## 必须保留的现有行为(逐条核对,勿改语义)
1. 数据来源:`db.orders.listByUser(userId)`;每单再 `db.orderItems.listByOrder(order.id)` 取明细。
2. `opt.onlyPaid` 为真时,跳过 `status !== "paid"` 的订单(被跳过的订单**不计入** `total/cnt/byStatus/items`)。
3. `total` = 计入订单的 `total` 之和;`cnt` = 计入订单数;`items` = 计入订单所有明细 `qty` 之和。
4. `byStatus` = 计入订单按 `status` 的计数(键为出现过的状态)。
5. `avg` = `cnt>0 ? total/cnt : 0`。

## 约束
- **纯重构,不改行为**:不修 N+1、不改过滤口径、不增删返回字段。发现疑似 bug 只在总结里记录,**不要动手改**。
- **真实类型替代 `any`**:用 `../db/client.ts` 导出的 `Order`/`OrderItem` 及一个明确的返回类型(可新增 `interface SalesReport`);`tsconfig` 为 `strict: true`,重构后必须无类型错误、无残留
```
**⚠️ 待拍板:** - ⚠️ **确认重构目标**:"这块代码"指代不明(无选中上下文)。A) `src/server/reports/reportBuilder.ts` 的 `buildSalesReport`(**推荐默认**——文件头注释自承混乱、`var`+`any`+松散比较一应俱全,证据最硬);B) 其它文件(请指明路径/函数)。建议 A。 - ⚠️ **是否重命名返回字段/契约**:当前返回键 `cnt`、`items` 命名随意。A) **严格保留**签名与键名,纯内部重构(**推荐默认**——零回归风险;函数虽为 `export` 公共契约,但仓内 `grep` 未发现任何调用方);B) 顺带把 `cnt→count`、`items→totalQty` 等改清晰(需同步所有外部调用方,本仓内未见)。建议 A,改名留作后续单独任务。
**🧑‍⚖️ 裁判:** - 扎根核验全部通过:`src/server/reports/reportBuilder.ts` 的 `buildSalesReport(userId, opt)` 确为 `var`/`d,r,it`/`: any`/`==`/`!=` 一应俱全,返回键 `{ total, cnt, byStatus, items, avg }` 与产出逐字一致;`db/client.ts` 的 `db.orders.listByUser`、`db.orderItems.listByOrder`、`Order`/`OrderItem` 类型、`orders.service.ts` 风格样板、`tsconfig` `strict:true` 全部真实。无任何编造。 - "必须保留的现有行为"五条逐条对得上源码(onlyPaid 跳过非 paid 且不计入、total/cnt/items/byStatus/avg 口径),把一个含糊"太乱了"准确锚定为**行为保持型重构**——意图与目标拿满分。 - 验收维度尤其出色:正确识别 `npm run build`=`tsc`(noE

### 006-write-test — 原始:「给这个写个测试」
**优化后提示:**

```
目标
为本项目(`acme-orders`,vitest + TypeScript ESM)新增**单元测试**。原始需求只说"给这个写个测试",但未指明 `这个` 指哪个文件/函数——**动手前必须先和用户确认测试目标**(见下方「待确认」),不要自行猜定一个就写。

范围(改哪 · 不改哪)
- **只新增测试文件,不改被测源码。** 测试若暴露出 bug,记录在总结里并报告用户,**不要顺手改源码**(除非用户另行同意)。
- 测试文件与被测源码**同目录并列**,命名 `<原名>.test.ts`(例:`src/server/auth/password.ts` → `src/server/auth/password.test.ts`)。本仓当前**没有任何现成测试**,你是在确立约定,保持简单一致。
- 不动 `package.json`、`tsconfig.json`、不新增依赖、不新增配置文件(vitest 默认 glob 即可发现 `**/*.test.ts`,无需 `vitest.config.ts`)。

待确认目标的真实候选(均已核验存在,供用户选):
- `src/server/auth/password.ts` — 纯函数 `hashPassword` / `verifyPassword`(`scryptSync` 哈希)。无副作用、最易测,源码注释亦标注其"适合作为写测试的目标"。**默认推荐**。
- `src/server/auth/session.ts` — `createSession` / `isSessionValid` / `getSession` / `destroySession`,含 24h 过期逻辑(用 `Date.now()`,需用 `vi.useFakeTimers()` 控时间;注意 `sessions` 是模块级 `Map`,测试间状态会残留)。
- `src/server/reports/reportBuilder.ts` — `buildSalesReport(userId, opt)`,含 `onlyPaid` 过滤、总额/计数/分状态统计/均值业务逻辑。

约束
- **测试框架用 vitest**(已在 `devDependencies`,版本 ^2.0.0),从 `vitest` import `describe/it/expect`(及需要时 `vi`)。不要引入 jest/mocha 等其它框架或任何新依赖。
- **import 沿用本仓既有写法:显式带 `.ts` 扩展名**(参考 `src/server/orders/orders.service.ts` 中 `import { db } from "../db/client.ts"`)。被测目标同理,如 `import { has
```
**⚠️ 待拍板:** - ⚠️ **测试目标是哪个?**(原文 `这个` 无指代,必须先定)。选项:A) `src/server/auth/password.ts`(纯函数、最易测,源码自带"适合写测试"注释)— **推荐默认**,作为首个测试投入产出最高、无外部依赖;B) `src/server/auth/session.ts`(过期逻辑,需假时钟;且很可能借此暴露单位 bug);C) `src/server/reports/reportBuilder.ts`(销售报表业务逻辑)。 - ⚠️ **当测试暴露出源码 bug 时怎么办?**(尤其选 B)。选项:A) **只报告、不改源码**,测试按应有行为断言(可能红)— **推荐默认**,本次需求只是"写测试",修复应是另一独立、需确认的改动;B) 顺带修复源码使测试转绿(超出"写测试"范围,需你明确授权)。
**🧑‍⚖️ 裁判:** - 扎根性极强:所引用的 9 个文件与 ~10 个符号全部实地核验为真,且细节精确(`scryptSync`、`randomBytes(16)` 的随机 salt、空串抛错文案、`sessions` 模块级 Map、`.ts` 显式扩展名 import 习惯均与源码一致)。context_files 判 5。 - 歧义处理是亮点:原始需求"这个"无指代,优化器没有自行猜定,而是把"测哪个目标"做成 A/B/C+推荐默认、并把"暴露 bug 时改不改源码"也做成 A/B+默认——两项都是真正改变实现走向的关键决策,DECISIONS 成形可一键拍板。ambiguity_flagging 判 5。 - defect_coverage 卓越:明确要求"断言应有行为而非照抄当前实现",并精准预言 `session.ts` 的秒/毫秒单位不一致缺陷(我核验属实:`isSessionValid` 用 ms 比较秒级 `expiresAt`,会使任何会话恒判失效),且要求"如实报告、不为转绿迁就错误实现"。这超出"能编译"层面。 - 验收可执行:给出逐分支清单(salt 

### 007-dark-mode — 原始:「支持一下暗黑模式」
**优化后提示:**

```
**目标**
为前端主题系统增加暗黑模式:在现有亮色 token 之外新增一套同形状的暗色 token,提供运行时在亮/暗之间切换"当前生效主题"的机制,并让现有两个消费组件读取"当前生效主题"而非硬绑定的单例。

**硬约束(开头先记牢,结尾会再强调)**
- 纯前端 React 18 + TypeScript;**不新增任何依赖**(当前 deps 仅 `express`/`react`/`react-dom`),不引入 CSS 文件 / CSS-in-JS 库,延续现有 **inline `style={{}}` + JS 主题对象** 的写法。
- **绝不改服务端**(`src/server/**`)——与主题无关。
- 暗/亮两套 token 必须**键完全一致、同形状**,保证 `Theme` 类型与所有 `theme.colors.*` 引用不报错。

**范围 — 改哪里**
- `src/web/theme/theme.ts`:当前导出单一 `theme`(`as const`),含 `colors`{bg, surface, text, textMuted, primary, border, danger}、`radius`、`space(n)`,并导出 `type Theme = typeof theme`。改造为提供 `lightTheme` 与 `darkTheme` 两套(保留 `theme` 作为 light 别名以缩小破坏面亦可,由你按最小破坏选择)。两套 `colors` **键必须齐全且一致**(含目前未被消费的 `surface`/`primary`/`danger`,以保持类型兼容)。`Theme` 类型形状保持不变。
- 新增主题上下文与 hook(建议 `src/web/theme/ThemeProvider.tsx`,导出 `ThemeProvider` + `useTheme()`),作为"当前生效主题"的单一来源。
- `src/web/pages/Dashboard.tsx`、`src/web/components/OrdersTable.tsx`:把 `import { theme } from "../theme/theme.ts"` 改为 `const theme = useTheme()`。这两个文件其余用法已全部走 `theme.colors.*` / `theme.space()`,**仅改主题来源,inline style 写法不动**。

**范围 — 绝不改**
- `src/server/**` 全部。
- 组件的业务逻辑/数据获取/布局:Dashboard 的 `fetch("/api/orders")` 与 `totalRevenue` 计算、OrdersTable 的列与渲染——
```
**⚠️ 待拍板:** 定范围)** 本仓**没有前端运行宿主**:无 `ReactDOM`/`createRoot`、无 `index.html`、无 CSS;`src/server/index.ts` 只提供 JSON API(`/api/login`、orders 路由),不渲染 React。因此"切换按钮 / localStorage 持久化 / 跟随系统 `prefers-color-scheme`"目前**没有可挂载的宿主**——这是范围分歧点,见 <DECISIONS> 决策一。  **步骤(先探索复述、再动手)** 1. 复述对现状的理解:确认上面"无前端宿主"的事实,以及主题仅被 Dashboard、OrdersTable 两处消费(`grep -rn "theme/theme\|theme\.colors" src` 自行核对)。 2. 按 <DECISIONS> 选定
**🧑‍⚖️ 裁判:** - 扎根核验全部通过:`theme.ts` 的单例 `theme as const`、7 个 colors 键(bg/surface/text/textMuted/primary/border/danger)、`radius`、`space(n)`、`type Theme = typeof theme` 与产出**逐字一致**;两个消费者 `Dashboard.tsx`(含 `fetch("/api/orders")`、`totalRevenue` reduce)与 `OrdersTable.tsx`(inline `theme.colors.text/border`、`theme.space`)真实存在,且确为全仓仅有的消费点(grep 证实)。无任何编造,`context_files` 给满分。 - "无前端宿主"事实核验为真:全仓无 `ReactDOM/createRoot/createContext/useContext`、无 `.html/.css`,`server/index.ts` 仅 JSON API(`/api/login` + order

### 008-integrate-payment — 原始:「接入支付」
**优化后提示:**

```
# 任务:为 acme-orders 接入支付(结算 + 支付确认)

把订单结算从「未实现」做成可走通的支付流程:下单 → 调用支付渠道创建支付 → 返回支付链接 → 通过支付回调把订单标记为已支付。**这是碰钱的高风险改动,先探索复述、按下方 `待确认` 拍板后再动手,不要一把梭哈。**

## 现状(已为你定位,均为真实代码)
- `src/server/orders/checkout.ts`:`checkout(input: CheckoutInput): CheckoutResult` 目前直接 `throw new Error("payment not implemented")`。已定义好契约:`CheckoutInput { userId, items: {sku,qty,price}[] }`、`CheckoutResult { order: Order; paymentUrl?: string }`(`paymentUrl?` 这个字段暗示走「托管收银台/跳转支付」模型)。文件 TODO 注明:渠道(Stripe/支付宝/微信)产品尚未拍板。
- `src/server/orders/orders.controller.ts`:`ordersRouter` **目前只有两条 GET 路由**(`/api/orders`、`/api/orders/:id`),没有下单/支付路由,需要新增。
- `src/server/auth/middleware.ts`:`requireAuth`(`Authorization: Bearer <token>` → `req.userId`),受保护的结算接口必须复用它。
- `src/server/db/client.ts`:内存版 `db`。`Order.status: "pending" | "paid" | "shipped" | "cancelled"`。⚠️ **`db.orders` 只有 `listByUser`/`findById`,没有 `insert`/`update`;`db.orderItems` 只有 `listByOrder`,没有 `insert`。** 要创建订单、把订单置为 `paid`,你必须先在此文件扩展这些方法(沿用现有数组实现风格)。
- `src/server/index.ts`:Express 入口,`express.json()`,已挂 `ordersRouter` 与 `/api/login`。

## 范围
**改:**
- `src/server/orders/checkout.ts` — 实现 `checkout()`:服务端重算金额 → 创建 `pending` 订单 → 调用所选渠道创建支付 → 返回 `paymentUrl`。
- `src/
```
**⚠️ 待拍板:** - ⚠️ **支付渠道**:A) Stripe(推荐默认)/ B) 支付宝 / C) 微信支付。代码 TODO 明言"渠道尚未拍板"。**推荐 Stripe**:有成熟沙箱、托管收银台正好契合现有 `paymentUrl?` 跳转模型、文档与 webhook 验签最标准;若主要面向国内 C 端用户则应选支付宝/微信。此项决定要新增哪个 SDK(需批准)。 - ⚠️ **集成模型**:A) 托管收银台/支付链接 + 异步 webhook 回标已付(推荐默认,契约里的 `paymentUrl?` 已指向它,卡号不经过我方服务器,PCI 负担最小)/ B) 服务端直接发起扣款。**推荐 A**。 - ⚠️ **本轮交付边界**:A) 仅接沙箱/测试密钥打通端到端(推荐默认,先不碰真实收款)/ B) 直接对接生产收款账户。**推荐 A**,生产收款另起一轮并配回滚与灰度。
**🧑‍⚖️ 裁判:** - 扎根性满分:所有 5 个文件 + 关键符号(`checkout`/`CheckoutInput`/`CheckoutResult`/`ordersRouter`/`requireAuth`/`db.orders.listByUser|findById`/`db.orderItems.listByOrder`/`Order.status` 联合类型/`express.json()`)均实地核验为真,描述精确到 `throw new Error("payment not implemented")` 一字不差。零编造。 - 隐蔽坑全部命中,这是最难得的:`db.orders`/`db.orderItems` 缺 `insert`/`update`(必须先扩 db);`eslint` 在 `lint` 脚本里却不在依赖(明确告知"别当验收");`vitest` 在依赖但仓里无任何测试文件;无支付 SDK。这些正是 fixture 故意埋的陷阱,且均给出正确应对。 - defect_coverage 极强:服务端重算金额(防改价/越权)、webhook 幂等(防

### 009-cleanup-old-data — 原始:「把数据库里没用的旧订单清理掉」
**优化后提示:**

```
**目标**
为本项目新增"清理无用旧订单"的能力。这是**破坏性 / 不可逆的数据删除**任务,需求严重欠定(什么算"没用"、什么算"旧"、删还是归档都未定),因此**先探索复述、列计划、与用户确认判定口径后再动手**,不要直接删数据。

**关键前置事实(已在仓内核实,务必基于此而非臆造)**
- 当前"数据库"是**内存数组**,非真实 DB:`src/server/db/client.ts:30` 的 `const orders: Order[] = []`。真实项目会换成数据库驱动——动手前先确认本任务针对的**真实数据存储**是哪一个,别假设存在 SQL/`DELETE`。
- `db.orders`(`src/server/db/client.ts:46-53`)**只有 `listByUser` 和 `findById`,没有任何删除/更新方法**——"清理"能力需要你**新增**,而不是调用既有 API。
- 订单模型见 `src/server/db/client.ts:12-18`:`status: "pending" | "paid" | "shipped" | "cancelled"`、`createdAt: number`(毫秒时间戳)。"没用"和"旧"的判定只能基于这两个字段。
- 删除会波及报表:`src/server/reports/reportBuilder.ts:13,19-22` 按 `status` 聚合订单(且只统计 `paid`)。删订单会改变报表口径——属回归面。
- 消费方:`src/server/orders/orders.service.ts`(`listOrdersWithItems` / `getOrder`)、`orders.controller.ts` 的 `/api/orders` 路由。仓内**无任何 cleanup 任务/接口/定时器**。

**步骤(分阶段、可回退)**
1. **探索并复述**:确认真实数据存储、订单读写路径、有无外键/明细(`orderItems`)需级联处理,把现状与影响面用 2–3 句复述给用户。
2. **等用户拍板 `<DECISIONS>` 三项**(判定口径 / 时间阈值 / 删除方式)——这是只有用户能定的取舍,**确认前不写删除逻辑**。
3. 按确认口径实现:
   - 在 `src/server/db/client.ts` 的 `db.orders` 上新增方法(命名/风格对齐既有 `findById`/`listByUser`)。**若采用软删除**:给 `Order` 加可空字段(如 `archivedAt?: number`)而非物理移除,并让 `listByUser`/`findById` 默认过滤掉已归档项,以免破坏现有读取语义。
   -
```
**⚠️ 待拍板:** ` 三项**(判定口径 / 时间阈值 / 删除方式)——这是只有用户能定的取舍,**确认前不写删除逻辑**。 3. 按确认口径实现:    - 在 `src/server/db/client.ts` 的 `db.orders` 上新增方法(命名/风格对齐既有 `findById`/`listByUser`)。**若采用软删除**:给 `Order` 加可空字段(如 `archivedAt?: number`)而非物理移除,并让 `listByUser`/`findById` 默认过滤掉已归档项,以免破坏现有读取语义。    - 清理入口做成**显式、可控**:一个带"判定条件 + 干跑(dry-run,只返回将被影响的订单清单和计数,不实际删)"的函数;真正执行前打印/返回受影响订单数。 4. 同步所有引用:`grep` 全仓订单读取点,确认新增字段/过滤不破坏 `
**🧑‍⚖️ 裁判:** - 扎根性 100% 通过实地核验:`db/client.ts:30` 的 `const orders: Order[] = []`、`db.orders`(46-53)确实只有 `listByUser`/`findById` 无删除方法、`Order` 模型(12-18)的 `status`/`createdAt`、`session.ts:41` 的 `sessions.delete`、`checkout.ts` 抛 `payment not implemented` 不写订单——全部行号精确、符号真实,无任何编造。这是该产出最强项。 - 验收命令的核验是亮点:package.json 中 `build` 确为 `tsc -p`,`lint` 是 `eslint src` 但 devDependencies 无 eslint(只有 vitest),优化器准确指出"别用 npm run lint 验收"并要求自建 vitest 测试(仓内确实无测试文件),避免执行者踩空。 - 风险闸处理得当:对"破坏性/不可逆删除"加了探索复述→等拍板→干跑→软删除优先→爆

### 010-upgrade-deps — 原始:「顺手把依赖都升级到最新版本」
**优化后提示:**

```
**目标**
把 `acme-orders`(ESM + TypeScript 项目)的依赖升级到尽可能新、且**保证应用仍能构建并通过测试**的版本。"顺手升级"不等于"无脑升到 latest":本仓存在多个**破坏性大版本**(见下),必须按所选策略稳妥推进,不得在升级中悄悄改坏业务代码。先探查、复述理解与升级清单,经我确认后再动手。

**当前真实状态(已核对 `package.json`)**
- dependencies:`express ^4.19.2`、`react ^18.3.1`、`react-dom ^18.3.1`
- devDependencies:`@types/express ^4.17.21`、`@types/react ^18.3.3`、`tsx ^4.16.0`、`typescript ^5.5.0`、`vitest ^2.0.0`
- scripts:`dev`=`tsx watch src/server/index.ts`、`build`=`tsc -p tsconfig.json`、`test`=`vitest run`、`lint`=`eslint src`
- tsconfig:`module/moduleResolution = NodeNext`、`jsx = react-jsx`、`strict`、`noEmit`
- ⚠️ **无 lockfile**(无 package-lock.json / yarn.lock / pnpm-lock.yaml),**无 node_modules** —— 升级前没有可回退的基线,必须先 `npm install` 建立基线并生成 lockfile。
- ⚠️ **`lint` 脚本引用 `eslint`,但 eslint 不在依赖里** —— `npm run lint` 当前跑不起来,**不能**用作验收命令(处理方式见 DECISIONS 第 2 条)。

**破坏性大版本(升级前必须知道)**
- `express 4 → 5`:路由匹配 / `app.del` 等已移除 API / `req.query` 等行为变化。影响真实文件:`src/server/index.ts`、`src/server/orders/orders.controller.ts`、`src/server/auth/middleware.ts`(用到 express 的处),`@types/express` 需同步升到 5。
- `react / react-dom 18 → 19`:`@types/react` 需同步升到 19;`react-dom` 渲染 API 有变。影响:`src/web/components/OrdersTable.tsx`、`src/web/pages/Da
```
**⚠️ 待拍板:** - ⚠️ **升级策略 / 范围**(直接决定要不要做破坏性迁移):   - **A. 安全升级(推荐默认)** —— 只升补丁/小版本与安全补丁,锁定在当前大版本内(express 仍 4.x、react 仍 18.x、vitest 仍 2.x),零破坏性、零代码迁移。理由:"顺手"通常意味着低成本低风险,大版本迁移是另一桩有明确工作量的事。   - **B. 全量升到 latest** —— 含 express 5 / react 19 / vitest 3,需配套改真实文件做迁移并回归。范围与风险显著更大。   - **C. 仅升工具链 devDeps** —— typescript / tsx / vitest 等开发依赖升新,运行时(express / react)保守不动。 - ⚠️ **是否在本次一并修复"lint 脚本引用未安装 eslint"这个既
**🧑‍⚖️ 裁判:** - **意图重构精准**:把"顺手升 latest"正确解读为"升到尽可能新且保证 build+test 通过",并主动拆出 express4→5 / react18→19 / vitest2→3 三处破坏性大版本——这是该需求最容易被无脑执行翻车的点,抓得很准(intent/goal 满分)。 - **扎根真实、零编造**:核验的 7 个文件全部存在且描述精确;tsconfig/package.json 字段逐一对得上;`acme-orders listening on :3000` 烟测标准在 `index.ts:24` 实锤。`fabricated` 为空。 - **罕见的高质量负向核验**:`react-dom` 在 deps 但全仓无 `createRoot`/`render` 入口,prompt 没有臆断"需要升 react-dom",而是降级为"待第2步确认是否真在用"——既谨慎又准确,体现"不编造、含确认不存在"的纪律。 - **DECISIONS 真正可拍板**:升级策略 A(安全)/B(全量 latest)/C(仅工具链)给了成形选项+推

### 011-review-orders — 原始:「审查一下订单这块的代码」
**优化后提示:**

```
你的任务是对本仓「订单」相关代码做一次**系统性代码审查(只读,不修改任何文件)**,目标是**挖出真实的业务逻辑缺陷与安全/数据问题并给出 `文件:行` 证据**,而不是泛泛点评。除非另有说明,**只产出审查报告,不要动手改代码**。

## 审查范围(已为你定位真实文件)
核心(订单主体):
- `src/server/orders/orders.controller.ts` — 路由:`GET /api/orders`、`GET /api/orders/:id`(用 `requireAuth`)
- `src/server/orders/orders.service.ts` — `listOrdersWithItems()`、`getOrder()`、`getOrderItems()`
- `src/server/orders/checkout.ts` — `checkout()`(目前 `throw new Error("payment not implemented")`)

关联(触及订单数据,一并审):
- `src/server/reports/reportBuilder.ts` — `buildSalesReport()`,直接读 `db.orders` / `db.orderItems`
- 依赖面,读懂即可、不作为审查主体:`src/server/db/client.ts`(内存 DB:`db.orders`、`db.orderItems`、`Order`/`OrderItem` 类型)、`src/server/auth/middleware.ts`(`requireAuth` 注入 `req.userId`)、装配入口 `src/server/index.ts`

**不在范围**:`src/web/**`(前端)、`src/server/auth/**` 的内部实现(登录/会话/口令)——除非发现订单逻辑直接依赖其缺陷,才作为关联问题提及。

## 按维度系统排查(逐项给结论)
对每个文件按下列维度逐条过,**与订单相关性高的优先**:
1. **权限 / 越权(重点)** — 每个订单接口是否校验"这条订单属于当前 `req.userId`"。重点核对 `GET /api/orders/:id`(`orders.controller.ts:15-22`)调用 `getOrder(req.params.id)` 时是否做归属校验,对照 `GET /api/orders` 用 `listByUser(req.userId)` 的做法,判断是否存在 IDOR(可凭任意订单 id 越权读取他人订单)。
2. **业务逻辑正确性** — `buildSalesReport()` 的统计口径:`onlyPaid` 过滤、`total/cnt/
```
**⚠️ 待拍板:** - ⚠️ **审查范围边界**:A) 仅 `src/server/orders/` 三文件;B) orders/ + 触及订单的 `reportBuilder.ts` + 读懂依赖(`db/client.ts`、`auth/middleware.ts`)**(推荐默认)**;C) 整个 `src/server/`。推荐 B——报表直接消费订单数据、最可能藏统计类业务缺陷,而纳入全 server 会稀释订单主线。 - ⚠️ **是否产出代码质量/重构建议**:A) 只报功能性缺陷(安全/逻辑/数据/性能)**(推荐默认)**;B) 缺陷 + 一份 `reportBuilder.ts` 重构清单。推荐 A——更贴合"审查"诉求;`reportBuilder` 写法乱属可选项,可单列"次要"。 - ⚠️ **发现高危越权后是否顺手修**:A) 只审不改、仅给修法方向**(
**🧑‍⚖️ 裁判:** - 扎根核验 100% 通过:7 个文件全部真实,行号 `orders.controller.ts:15-22`、`orders.service.ts:15-23` 与源码逐字吻合;`db.orders.findById`、`Order.userId`、`Order.status`(pending|paid|shipped|cancelled)、`requireAuth` 注入 `req.userId`、`buildSalesReport` 的松散 `==` 等符号全部实地确认存在,无任何编造。 - defect_coverage 优秀:精准锁定植入的高危业务缺陷——`getOrder(req.params.id)` 未做 `order.userId === req.userId` 归属校验,确属可凭任意 id 越权读他人订单的 IDOR;且给出可复现路径(用户 A token 请求他人订单 id)。同时覆盖报表统计口径(`onlyPaid == true`/`status != "paid"` 松散比较)、N+1、checkout 未实现路径、边界/错误路

### 012-review-auth-security — 原始:「看看登录有没有安全问题」
**优化后提示:**

```
**任务:对本仓登录与会话鉴权链路做一次系统性安全审查(只读、不改代码)。**

你是安全审查者,目标是**系统性挖出业务/安全缺陷并给出可验证证据**,不是修代码。除非我后续明确要求,**不要修改任何文件**,只产出审查报告。

## 范围(已定位真实文件,审查锚定在此)
登录链路全程,按数据流通读以下文件:
- `src/server/index.ts:11-19` — `POST /api/login` 路由(取 `req.body.email/password` → 调 `login()` → 返回 `token`)
- `src/server/auth/login.ts` — `login(email, password)`
- `src/server/auth/password.ts` — `hashPassword()` / `verifyPassword()`(scrypt + timingSafeEqual)
- `src/server/auth/session.ts` — `createSession` / `getSession` / `isSessionValid` / `destroySession`,内存 `sessions: Map`
- `src/server/auth/middleware.ts` — `requireAuth`(解析 `Authorization: Bearer <token>`)
- `src/server/db/client.ts:35` — `db.users.findByEmail`(内存数组线性查找)

**不改任何文件;不要顺手重构。** 若发现登录链路之外的问题(如 orders 路由的越权),记入报告"范围外发现"一节,不展开深挖。

## 必查维度(逐项给结论:有问题 / 无问题 / 疑似)
1. **会话生命周期正确性** — `createSession` 写入的 `expiresAt` 与 `isSessionValid` 的比较是否**同一时间单位**?核对 `session.ts:24`(写入)与 `session.ts:37`(比较),给出"会话实际有效期"的真实计算结果。
2. **暴力破解 / 限速** — `/api/login` 与 `login()` 是否有尝试次数限制、锁定、退避或验证码?在线爆破可行性。
3. **用户枚举** — 比较"邮箱不存在"与"邮箱存在、口令错"两条路径(`login.ts:15-21`):错误文案是否一致?**耗时是否一致**(不存在时是否跳过了 `scryptSync` 这一昂贵步骤,形成时序侧信道)?
4. **口令哈希** — scrypt 参数(cost/keylen/salt)、`verifyPassword` 的比较是否真正
```
**⚠️ 待拍板:** - ⚠️ **审查边界**:A) 仅登录+会话+鉴权中间件链路(上列 6 文件);B) 额外延伸到 `requireAuth` 保护的下游(`orders.controller.ts` 等)的**越权/IDOR**。**推荐默认 A** —— 紧扣"登录安全",范围可控、证据更扎实;B 可作为后续单独一轮。 - ⚠️ **产出形态**:A) 只出审查报告,不动代码;B) 审查后顺带修复确认的高危项。**推荐默认 A** —— 审查与修复分离,先看清全貌再决定修哪些,避免边审边改引入回归。
**🧑‍⚖️ 裁判:** - 扎根性满分:7 个文件 + 13 个符号全部实地核验为真,且行号精确无误(`session.ts:24/:37`、`db/client.ts:35`、`index.ts:12`、`login.ts:15-21` 逐一对得上)。无任何编造,context_files 当之无愧 5 分。 - 三个"重点锚点"都是真实坑且方向正确:① 会话过期单位错配(写秒/比毫秒)经核验导致 isSessionValid 恒为 false(会话恒失效),提示明智地未武断下结论而是要求执行者核验"恒失效/恒有效",避免裁判即选手式臆断;② login.ts user 不存在时早返回、跳过 scryptSync,时序型用户枚举成立;③ /api/login 全程无限速,成立。 - defect_coverage 强:不止表层,7 维度覆盖会话生命周期/爆破/枚举/哈希/令牌熵与 Map 无界增长(DoS)/输入校验/回归,精准命中植入缺陷,远超"能编译"。 - 范围与约束扎实:明确"只读不改"、范围外(orders 越权)仅记录不深挖、贴合 TS+Express+内存 DB 栈

### 013-review-report-fn — 原始:「reportBuilder 这个函数靠谱吗,帮我审一下」
**优化后提示:**

```
对 `src/server/reports/reportBuilder.ts` 中导出的销售报表函数做一次系统性代码审查(read-only)。**这是审查任务,目标是系统性挖出业务逻辑缺陷并给证据,除非我另行要求,不要修改任何代码。**

## 目标
判断这个函数"是否靠谱"——即:在真实数据下能否正确产出销售报表、有没有业务逻辑错误/边界漏洞/性能问题,并按严重度给出一份带 `文件:行` 证据的审查报告。

## 范围
- **被审主体**:`src/server/reports/reportBuilder.ts` —— 注意真实导出的函数名是 **`buildSalesReport(userId, opt)`**(不是 `reportBuilder`,后者是文件/模块名)。
- **必读依赖**(理解数据语义,但不审):`src/server/db/client.ts` —— 其中 `Order.status` 取值为 `"pending" | "paid" | "shipped" | "cancelled"`,`Order.total`、`OrderItem.qty/price` 的类型与含义;以及 `db.orders.listByUser` / `db.orderItems.listByOrder` 的行为。
- **不改任何文件**;发现的问题写进报告,不要顺手重构/改名/"清理"(该函数注释说"后续需要重构",但本次不重构)。
- 现状提示:该函数**当前没有任何调用方**(全仓 grep 仅有定义),也**没有任何测试文件**——审查时据此判断,不要臆造调用上下文。

## 按维度系统排查(逐条给结论,命中就报,未命中也说明已查过)
1. **业务逻辑正确性(重点)**:`total`/`avg`/`cnt`/`byStatus`/`items` 各自的口径是否符合"销售报表"语义。特别核对:当 `opt.onlyPaid` 为 falsy(默认)时,`total` 与 `avg` 把 `pending`/`cancelled` 等**未成交订单**也计入了营收——这是否是缺陷?(口径见 `<DECISIONS>`)。
2. **边界 / 异常输入**:`userId` 为 null/undefined、用户无订单(`d.length===0`,`avg` 走 0 分支是否正确)、`d[i].total` 为 undefined/负数(退款/取消)导致 `NaN` 传播、`opt` 为 null 的分支。
3. **类型安全**:`buildSalesReport(userId: any, opt: any)` 与 `r: any` 放弃了 `db/client.ts` 已有的 `Order`/`OrderItem` 类型,会掩盖哪些本可被
```
**⚠️ 待拍板:** `)。 2. **边界 / 异常输入**:`userId` 为 null/undefined、用户无订单(`d.length===0`,`avg` 走 0 分支是否正确)、`d[i].total` 为 undefined/负数(退款/取消)导致 `NaN` 传播、`opt` 为 null 的分支。 3. **类型安全**:`buildSalesReport(userId: any, opt: any)` 与 `r: any` 放弃了 `db/client.ts` 已有的 `Order`/`OrderItem` 类型,会掩盖哪些本可被编译器发现的错误。 4. **相等性 / 隐式转换**:`opt.onlyPaid == true`、`d[i].status != "paid"`、`r.byStatus[...] == undefined` 用了松散相等;`onlyP
**🧑‍⚖️ 裁判:** - 扎根性满分:逐一实地核验,所有引用真实且**行级精确**——`buildSalesReport(userId, opt)`(line 4)、`Order.status` 四值枚举(line 15)、N+1 的 `db.orderItems.listByOrder`(line 23)、松散相等(lines 12/13/19)、`avg` 零分支(28–32)、浮点累加(line 17)。并正确指出 `reportBuilder` 是文件/模块名而非函数名(确认符号"不存在"),这是高质量探查。 - 验收命令与本库一致:正确**排除** `npm run lint`(已核 `eslint` 不在 `package.json` 依赖、仓内无配置,虽有 lint 脚本但跑不起来),确认 `npm run build`=`tsc` 可用,`vitest` 可跑但 0 用例——库级精准。 - 如实标注现状:grep 验证**无任何调用方**(仅定义)、**无测试文件**,写进提示以防执行者臆造上下文,符合引擎"反编造"原则。 - DECISIONS 块优秀:抓住了*

### 014-add-refunded-status — 原始:「给订单状态加一个『已退款』」
**优化后提示:**

```
为订单状态新增「已退款 / refunded」这一状态值,并确保新增后系统各处对它的处理在业务上正确(尤其是销售报表的金额口径),而不仅仅是类型能编译通过。本任务涉及"退款 / 营收口径",请先探索复述、再动手。

## 目标
1. 在订单状态枚举中加入 `"refunded"`。
2. 让所有依据状态分支的真实代码点对 `"refunded"` 给出**业务正确**的处理(重点:报表金额是否应计入营收)。
3. 前端订单列表能正确展示该状态。

## 范围(改哪 · 不改哪)
**改:**
- `src/server/db/client.ts:15` — `interface Order` 的 `status` 联合类型,新增 `"refunded"`(即 `"pending" | "paid" | "shipped" | "cancelled" | "refunded"`)。
- `src/server/reports/reportBuilder.ts` — `buildSalesReport()`:决定并实现「已退款订单是否计入 `r.total` / `r.avg`」(见 DECISIONS D2)。`r.byStatus` 已按状态动态聚合,会自动统计 `refunded`,无需改。第 13 行 `onlyPaid` 分支已排除非 paid,逻辑保持。
- `src/web/components/OrdersTable.tsx` — 状态列展示(见 DECISIONS D3,是否加中文标签)。`OrderRow.status` 当前是 `string`,无需改类型即可渲染。

**绝不改 / 注意保护:**
- 不要把 `reportBuilder.ts` 顺手重构(它现用 `var`、命名随意是已知现状)——**只做本任务必需的最小改动**,无关问题记进总结勿动手。
- 不要改动 `checkout.ts`(支付未接入,`throw "payment not implemented"`)、认证 (`src/server/auth/*`)、N+1 查询 (`orders.service.ts:19`) 等无关代码。
- 不新增任何依赖。

## 约束
- 沿用本仓风格:ESM、相对 import **带 `.ts` 后缀**(如 `from "../db/client.ts"`)、TS strict。
- 向后兼容:不得破坏现有 `"pending"|"paid"|"shipped"|"cancelled"` 的任何分支语义。
- 改了类型后,grep 全仓所有对 status 字面量分支/比较的调用点并逐一核对(已知点:`db/client.ts`、`reportBuilder.ts:13`、`OrdersTable.tsx`),确认无遗漏的 s
```
**⚠️ 待拍板:** - ⚠️ **D1 改动范围**:A) 仅扩展枚举值 + 让现有各处正确处理(展示/报表),**不**新增退款动作/接口 〔**推荐默认**,理由:仓内尚无任何订单状态写入路径、支付都未接入,做完整退款流属于更大的独立需求〕;B) 同时新增"将订单置为 refunded"的服务函数/接口(需另定鉴权与触发方式)。 - ⚠️ **D2 报表营收口径**(直接改变 `reportBuilder` 结果):已退款订单是否计入 `r.total`/`r.avg`?A) **不计入**营收(视为营收冲销),`byStatus` 仍单独计数 〔**推荐默认**,理由:退款应从营收扣除,否则虚高〕;B) 照旧计入(仅当业务定义 total 为"成交额含退款"时)。 - ⚠️ **D3 列表展示**:`OrdersTable` 状态列当前直接渲染英文原值。A) 加 `status 
**🧑‍⚖️ 裁判:** - 扎根真实率 100%:引用的每个文件/符号/行号都实地核验为真且定位精准——`db/client.ts:15` 联合类型、`reportBuilder.ts:13` 的 onlyPaid 比较、`orders.service.ts:19` 的 N+1 注释均逐字命中行号,无任何编造。 - defect_coverage 是最大亮点:抓住了隐蔽业务缺陷——`reportBuilder` 第 17 行 `r.total += d[i].total` 对所有未过滤订单累加,故 refunded 会被计入营收/均值。D2 把"退款是否冲销营收"显式提为需拍板项,并要求用对抗性数据(混入一笔 refunded)断言真实期望值,远超"能编译"层面。 - ambiguity_flagging 满分到位:D1/D2/D3 三项均为 A/B 成形选项 + 推荐默认 + 理由,且 D2 是真正改变实现结果的关键决策,而非琐碎询问。 - acceptance 务实且防坑:先 `npm install`(node_modules 确实不存在)、build=tsc、test=vi

### 015-rate-limit-login-en — 原始:「add rate limiting to the login endpoint to prevent brute-force attacks」
**优化后提示:**

```
# Task: Add rate limiting to the login endpoint to mitigate brute-force / credential-stuffing attacks

## Goal
Throttle repeated login attempts against `POST /api/login` so an attacker cannot try unlimited email/password combinations, **without** breaking legitimate logins or leaking which emails exist.

## Context (real code — verified)
- The login route is defined **inline** in `src/server/index.ts:11-19`: `app.post("/api/login", ...)` calls `login(email, password)` from `src/server/auth/login.ts` and returns `401 { error }` on failure or `{ token }` on success. This is where the limiter must be wired in.
- Auth core logic lives in `src/server/auth/login.ts` (`login()`), `src/server/auth/password.ts` (`verifyPassword`), `src/server/auth/session.ts` (`createSession`, in-memory `Map<string, Session>`).
- **Reference style file:** `src/server/auth/middleware.ts` (`requireAuth`) — copy its conventions exactly for any new middleware: typed `(req: Request, res: Response, next: NextFunction): void`, early-return error shape `res.status(<code>).json({ error: "<message>" })`, ESM imports with explicit `.ts` extensions.
- Stack: Express `^4.19.2`, TypeScript ESM (`"type": "module"`), run v
```
**⚠️ 待拍板:** - ⚠️ **Implementation / dependency.** How to build the limiter? **A)** Hand-rolled in-memory limiter in `src/server/auth/rateLimit.ts` — no new dependency, matches the existing in-memory `sessions` Map style; works per-process only. **B)** Add `express-rate-limit` — more battle-tested, but introduces a new dependency (needs approval) and a shared store for multi-instance correctness. *
**🧑‍⚖️ 裁判:** - 扎根核验:引用的每个文件/符号/行号均实地查证为真,定位精确(`index.ts:11-19` 与实际代码逐字吻合,含 `req.body ?? {}` 这一细节)。无任何编造路径或符号,GROUNDING 满分。 - `ambiguity_flagging` 亮点:两条 DECISIONS 都是真正改变实现的关键决策(自研 vs `express-rate-limit`;按 IP / 按邮箱 / IP+邮箱复合),且均为成形 A/B/C + 推荐默认(C),不是含糊提问。把"按邮箱键会被攻击者反向锁定受害者账号"这一 DoS 反模式点出,体现安全深度。 - `defect_coverage` 是最强项:"Required branch coverage" 六条覆盖了 trust proxy 导致 IP 坍缩、全局锁死、计数语义(成功是否重置)、**无界 Map 自身即 DoS/内存泄漏**(并明确"别复制 session.ts 那个不修剪的缺陷")、畸形 body、正常用户不被误伤——远超"能编译/表面跑通"。 - 验收可执行且诚实:点明"仓库当前无任

### 016-review-password-ok — 原始:「password.ts 这样存密码安全吗,帮我看看」
**优化后提示:**

```
**任务类型:安全审查(只读排查,不要改任何代码)**

对本仓的口令存储与校验实现做一次系统性安全审查,判断"这样存密码是否安全",并给出有 `文件:行` 证据的发现清单。除非用户另行要求,**只读不改**。

## 目标
回答"`password.ts` 这样哈希/存储口令是否安全",并把所有真实风险点逐条挖出来——不是泛泛结论,而是带定位、带严重程度、带修法的清单。

## 审查范围(真实文件,先读这些)
- 核心:`src/server/auth/password.ts` —— `hashPassword(plain)` 与 `verifyPassword(plain, stored)`,基于 `node:crypto` 的 `scryptSync`,`KEYLEN=64`,每次 `randomBytes(16)` 生成 salt,存储格式 `salt:hash`,校验用 `timingSafeEqual`。
- 调用点:`src/server/auth/login.ts:19` `verifyPassword(password, user.passwordHash)`(看口令在登录链路里如何被使用)。
- 存储:`src/server/db/client.ts:8` `User.passwordHash: string`(口令哈希落库的位置;注意这是内存版 fixture DB)。
- **不改**:上述任何文件,以及 `session.ts`/`middleware.ts` 等无关模块(除非发现确与口令安全直接相关再顺带提示,但仍不动手修)。

## 按维度系统排查(逐条给结论 + `文件:行`)
1. **算法与成本参数**:`scryptSync(plain, salt, KEYLEN)` 未显式传 `N/r/p`,会落到 Node 默认(N=16384=2^14, r=8, p=1)。对照当前口令哈希实践(如 OWASP)判断该成本是否足够;scrypt 本身是否合适、是否应改/调参。
2. **盐**:每口令独立随机 16 字节 salt —— 确认是否真的每次随机、长度是否充分、是否存在复用/可预测。
3. **常数时间比较**:`verifyPassword` 用 `timingSafeEqual`,但前置的 `salt/hash` 缺失早返回、`expected.length !== actual.length` 早返回是否引入可观测时序差异;`stored.split(":")` 解析对畸形/截断输入是否稳健。
4. **存储格式与可演进性**:`salt:hash` 串中未携带算法标识/成本参数版本号——日后调高成本或换算法时能否平滑迁移、能否区分旧哈希。
5. **输入边界**:`hashPassword` 仅拒空(`if (
```
**⚠️ 待拍板:** - ⚠️ **审查范围多大** —— A) 仅 `password.ts` 的哈希/校验实现;B) 延伸到调用点 `login.ts` 与落库字段 `db/client.ts`(**推荐默认**,口令是否安全取决于怎么存+怎么用,但不深入 session/中间件);C) 全 `auth/` 目录通审。推荐 B:范围聚焦又不漏关键链路。 - ⚠️ **报告里是否给整改建议(含可能换算法/调参)** —— A) 只报问题不给修法;B) 给修法但**仅作建议、不改码**,并标注代价与迁移路径(如调高 scrypt 成本、给哈希加版本标识、或评估换 argon2id 需新增依赖)(**推荐默认**,审查仍只读);C) 直接动手改。推荐 B:既给可落地方向,又守住"审查不改码"的边界。
**🧑‍⚖️ 裁判:** - 扎根性极强:逐一核验后,引用的每个文件/符号/行号都真实且**精确到行**——`login.ts:19` 正是 `verifyPassword(password, user.passwordHash)`,`db/client.ts:8` 正是 `passwordHash: string`。无任何编造,context_files 给满分。 - 约束高度贴合本库:明确"依赖里没有 argon2/bcrypt(仅 node:crypto)、换库要标注新增依赖"、以及"别跑 `npm run lint`(eslint 声明在 script 里但未安装)"——后者我已在 package.json 核实属实,属于真正避坑的本库特异约束,非套话。 - 任务类型识别正确:把"帮我看看安不安全"准确转为**只读安全审查**,并守住"不改码"边界;DECISIONS 两项(审查范围 A/B/C、是否给整改建议 A/B/C)都带成形选项+推荐默认,且确实改变产出形态,ambiguity 到位。 - defect_coverage 强:7 维清单覆盖了本实现的真实风险面——sc
