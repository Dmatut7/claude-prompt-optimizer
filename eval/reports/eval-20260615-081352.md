# 评测报告 20260615-081352

- 模型: `默认`  · 条目: 10  · 成功解析: 10  · 裁判: 开(10)
- **自评清晰度: 原始 2.4/40 → 优化后 36.9/40  (+34.5)**
- **裁判清晰度(权威): 原始 2.8/40 → 优化后 39.0/40  (+36.2)**
- 自评 vs 裁判(优化后)差: -2.1（正=自评偏乐观）
- 扎根真实性: 引用 205 处,核验真实 205 处 (100%);编造 0 处
- 输出完整度(四个内容标签齐全率): 100%

## 逐维度平均(before → after)

| 维度 | 自评 b→a | 裁判 b→a |
|---|---|---|
| 意图识别 | 1.3→4.5 | 1.5→**5.0** |
| 目标明确 | 1.0→4.3 | 1.0→**4.9** |
| 关键上下文与真实文件 | 0.0→5.0 | 0.0→**5.0** |
| 范围界定 | 0.1→4.9 | 0.1→**5.0** |
| 约束 | 0.0→4.7 | 0.1→**5.0** |
| 验收标准 | 0.0→4.0 | 0.0→**5.0** |
| 歧义标注 | 0.0→4.9 | 0.0→**4.5** |
| 业务缺陷覆盖 | 0.0→4.6 | 0.1→**4.6** |

## 逐条结果

| id | 自评 after | 裁判 after | 扎根(真/引) | 完整度 | 状态 |
|---|---|---|---|---|---|
| 001-fix-login-bug | 37 | 39 | 18/18 | 100% | ✓ |
| 002-make-page-prettier | 37 | 39 | 20/20 | 100% | ✓ |
| 003-add-export | 37 | 39 | 22/22 | 100% | ✓ |
| 004-optimize-perf | 33 | 38 | 25/25 | 100% | ✓ |
| 005-refactor | 39 | 39 | 16/16 | 100% | ✓ |
| 006-write-test | 37 | 39 | 19/19 | 100% | ✓ |
| 007-dark-mode | 37 | 39 | 20/20 | 100% | ✓ |
| 008-integrate-payment | 38 | 40 | 26/26 | 100% | ✓ |
| 009-cleanup-old-data | 36 | 40 | 23/23 | 100% | ✓ |
| 010-upgrade-deps | 38 | 38 | 16/16 | 100% | ✓ |

## 逐条优化样本(节选)

### 001-fix-login-bug — 原始:「修一下登录的 bug」
**优化后提示:**

```
# 任务:修复登录会话失效的 Bug(acme-orders 后端)

## 目标
让用户登录后签发的会话在有效期内真正可用——登录成功拿到 token 后,带着该 token 访问受保护接口应正常通过鉴权,而不是立刻返回 401「未登录或会话已过期」。

## 背景与最可能的根因(已定位,需你先复现确认)
本仓登录链路:`POST /api/login`(`src/server/index.ts:11`)→ `login()`(`src/server/auth/login.ts:14`)→ `createSession()`(`src/server/auth/session.ts:18`);后续请求经 `requireAuth()`(`src/server/auth/middleware.ts:11`)调用 `isSessionValid()`(`src/server/auth/session.ts:35`)校验。

**强烈怀疑的缺陷:会话过期时间单位不一致(秒 vs 毫秒)**
- `src/server/auth/session.ts:24` 写入 `expiresAt = Math.floor(Date.now()/1000) + SESSION_TTL_SECONDS`,单位是**秒**(约 1.75e9)。
- `src/server/auth/session.ts:37` 校验 `return Date.now() < session.expiresAt`,左边 `Date.now()` 单位是**毫秒**(约 1.75e12)。
- 后果:毫秒值恒大于秒值,`isSessionValid()` **永远返回 false**,于是 `requireAuth` 对任何带 token 的请求都回 401。表现为「能登录、拿到 token,但马上就像过期一样用不了」。

请先用一个能复现的测试/手动调用确认此根因,再动手。

## 范围
- **改这里(主)**:`src/server/auth/session.ts` —— 统一 `expiresAt` 与校验两端的时间单位。
- **绝不改**:`src/server/auth/password.ts`(口令哈希、常数时间比较已正确)、`src/server/auth/login.ts` 的错误文案策略(统一返回「邮箱或口令不正确」是防用户枚举的有意设计,保留)、`src/server/auth/middleware.ts` 的鉴权逻辑(除非确认它也涉及单位问题)、以及 orders/web 等无关模块。
- 顺手发现的其它问题(见下「次要观察」)**记进总结,不要顺手改**。

## 约束
- 这是**认证/会话**敏感区:做**最小改动**,不重构、不改公共导出签名(`Session`、`c
```
**⚠️ 待拍板:** - ⚠️ **这是否就是你遇到的那个登录 bug?** 我据代码定位到「会话单位不一致 → 登录后立即失效」这一最可能根因;但你的原话很泛。若你实际症状是别的(例如「正确口令却登录失败」「报错信息不对」「前端登录页问题」),请补充**现象/复现步骤/报错**,我据此调整方向。默认按上述根因推进。 - ⚠️ **修复方向(单位统一到哪边)**:① 推荐——把 `expiresAt` 改为**毫秒**(`Date.now() + SESSION_TTL_SECONDS*1000`),与 `Date.now()` 全程一致、改动面最小;② 或保持秒,把校验改为 `Math.floor(Date.now()/1000) < expiresAt`。两者皆可,默认①。如你对会话时间表示有偏好请指定。
**🧑‍⚖️ 裁判:** - 根因诊断完全属实且逐字精确:`session.ts:24` 确为 `expiresAt: Math.floor(Date.now()/1000) + SESSION_TTL_SECONDS`(秒),`session.ts:37` 确为 `return Date.now() < session.expiresAt`(毫秒比秒),`isSessionValid` 恒 false → `requireAuth` 对任何带 token 请求返回 401。这是真实、隐蔽的业务逻辑缺陷,提示对其定位准确。 - 18 个引用文件/符号全部查证存在(index.ts/login.ts/session.ts/middleware.ts/password.ts/package.json/tsconfig.json + login/createSession/isSessionValid/requireAuth/getSession/destroySession/Session/expiresAt/SESSION_TTL_SECONDS/db.users.insert/has

### 002-make-page-prettier — 原始:「把这个页面弄好看点」
**优化后提示:**

```
**目标**
改善 `src/web/pages/Dashboard.tsx`(订单仪表盘页)的视觉质量,使其从当前"朴素的内联样式"升级为更精致、更易读的界面。这是一次**纯外观/展示层**改动:不改变数据、行为或 API 契约,只让现有内容更好看、更易读。

**范围 —— 改这里**
- `src/web/pages/Dashboard.tsx`:页面容器、标题(`<h1>仪表盘</h1>`)、统计行(`共 N 笔订单 · 总额 ¥…`)的视觉呈现。可把统计做成卡片/指标块。
- `src/web/components/OrdersTable.tsx`:表格样式(表头、行、斑马纹/悬停、对齐、间距、圆角、边框、状态列的视觉化)。
- `src/web/theme/theme.ts`:**仅当**需要新 token 时在此扩展(如 `colors.success`、`colors.warning`、阴影 `shadow`),保持与现有结构一致;**不要**在组件里硬编码新的十六进制色值,一律走 theme token。

**范围 —— 绝不改**
- `src/server/**` 全部(后端、鉴权、订单、报表)。
- `Dashboard.tsx` 中的数据获取逻辑(`fetch("/api/orders", …)`)、`totalRevenue` 计算、`token` 处理。
- `OrdersTable.tsx` 中的 `OrderRow` 接口与字段(`id/status/total/itemCount/createdAt`)、`/api/orders` 的响应契约。
- 现有中文文案与列含义(订单号/状态/金额/件数);不增删列、不加排序/筛选/导出等**新功能**(本任务只做外观,功能属另议,见待确认)。

**约束(从本仓现状推断,务必遵守)**
- **不引入任何新依赖**:本项目没有 Tailwind / CSS Modules / styled-components,样式是「React 内联 style + `theme` token」。沿用这一模式,不要引入 CSS 框架或新库(`package.json` dependencies 仅 express/react/react-dom)。
- **复用既有 theme token**:优先使用当前已定义但被闲置的 token —— `colors.surface`(#f7f8fa,可做卡片/表头底)、`colors.primary`(#2563eb)、`colors.danger`、`radius.sm/md`、`space(n)`。例子胜于规则:照 `OrdersTable.tsx` 现有的 `theme.space()`/`theme.colors.*` 写法来写。
- Typ
```
**⚠️ 待拍板:** `)改造:统计区、表格、状态列视觉化。如需新色值/阴影,先加进 `theme.ts` 再引用。 3. 显式覆盖以下**展示分支**(逐条处理并自检):    - **空状态**:`rows.length === 0` 时,当前表格只剩一个空表头。给出友好空态(如「暂无订单」),而非空白表。    - **未知/任意 status 值**:`status` 是自由字符串;若做状态着色,必须对未匹配到的状态有**兜底样式**,不可崩。    - **长内容不溢出**:长订单号、大金额下的对齐/换行/截断表现合理。    - **多行**:几十行时斑马纹/边框/间距仍清晰。 4. 给出改动前后的简述(改了哪些视觉点、为何),并贴验证输出。  **验收标准** - ✅ `npm install` 后 `npm run build`(实为 `tsc -p tsconfig.j
**🧑‍⚖️ 裁判:** - **逐项实地核验,零编造。** 三个目标文件全部真实存在;`Dashboard.tsx` 中 `<h1>仪表盘</h1>`(L21)、统计行「共 N 笔订单 · 总额 ¥…」(L23)、`fetch("/api/orders", … Bearer token)`(L12)、`totalRevenue = rows.reduce(...)`(L17)、`token` 入参(L8)全部精确命中。`OrderRow` 接口字段 `id/status/total/itemCount/createdAt`(OrdersTable.tsx L4–10)逐字符正确,`status: string` 确为自由字符串 → "未知状态需兜底"的提醒成立。 - **theme token 的"闲置"判断完全准确。** `theme.ts` 中 `colors.surface(#f7f8fa)`、`colors.primary(#2563eb)`、`colors.danger(#dc2626)`、`radius.sm/md`、`space(n)` 均已定义;核验两个组件,这些 

### 003-add-export — 原始:「加个导出功能」
**优化后提示:**

```
为 acme-orders(订单管理)新增「订单导出」功能。在动手前先按「步骤 0」复述理解并确认产品选择,再实现。

## 目标
让已登录用户把自己的订单列表导出为可下载文件。当前前端订单表格明确"没有导出按钮"(见 `src/web/components/OrdersTable.tsx:13` 注释),需补上端到端的导出能力。

## 默认方案(若用户未另选,按此执行,但「待确认」项须先确认)
- 导出对象:**当前用户的订单列表**(`id / status / total / itemCount / createdAt`),与 `GET /api/orders` 返回的字段一致。
- 导出格式:**CSV**(理由见约束:当前无任何 CSV/xlsx 依赖,手写 CSV 可零新增依赖)。
- 实现形态:**后端新增导出接口 + 前端加「导出」按钮触发下载**。

## 范围
**改这些:**
- `src/server/orders/orders.controller.ts`:在 `ordersRouter` 上新增受保护路由 `GET /api/orders/export`,挂 `requireAuth`,返回 CSV。
- 序列化逻辑:新增一个纯函数(放在 `src/server/orders/` 下新文件,如 `ordersExport.ts`,或 `orders.service.ts` 内),把 `OrderWithItems[]`(来自 `listOrdersWithItems`,见 `src/server/orders/orders.service.ts:15`)转成 CSV 字符串。**保持纯函数、便于单测**。
- `src/web/pages/Dashboard.tsx` 与/或 `src/web/components/OrdersTable.tsx`:加「导出」按钮,样式复用 `src/web/theme/theme.ts` 的 `theme.colors` / `theme.space`,与现有元素风格一致;点击后带 `Authorization: Bearer ${token}` 请求导出接口并触发浏览器下载。

**绝不改这些:**
- `src/server/db/client.ts` 的数据模型(`Order` / `OrderItem` / `db`)与 `src/server/auth/*` 认证逻辑。
- 现有 `GET /api/orders`、`GET /api/orders/:id` 的行为与返回结构。
- `src/server/orders/checkout.ts`、支付/账务相关逻辑。
- ⚠️ 不要顺手"修"或复制 `orders.controller.ts:15-22` 里 `getOrder(re
```
**⚠️ 待拍板:** `。 </OPTIMIZED>  <SCORECARD> {   "dimensions": {     "intent":             {"before": 1, "after": 4},     "goal":               {"before": 1, "after": 4},     "context_files":      {"before": 0, "after": 5},     "scope":              {"before": 0, "after": 5},     "constraints":        {"before": 0, "after": 5},     "acceptance":         {"before": 0, "after": 4},     "ambiguity_flaggi
**🧑‍⚖️ 裁判:** - 接地极其扎实:逐项核验全部命中,且行号精确——`OrdersTable.tsx:13` 注释确为「没有导出按钮」、`orders.service.ts:15` 正是 `listOrdersWithItems`、`orders.controller.ts:15-22` 正是 `/api/orders/:id` 调 `getOrder(req.params.id)` 的那段。`Order/OrderItem/db`、`requireAuth`、`AuthedRequest.userId`、`theme.colors/space`、`¥{total.toFixed(2)}` 均真实存在。context_files 判 5,无任何编造。 - defect_coverage 是最大亮点:准确识别出 `getOrder` 仅 `db.orders.findById(id)`、不校验归属的**真实越权(IDOR)**隐患,并明令导出不得沿用该模式、须严格按 `req.userId`/`listOrdersWithItems(req.userId!)` 取数;还覆盖 C

### 004-optimize-perf — 原始:「性能优化一下」
**优化后提示:**

```
# 任务:后端订单读取路径的性能优化(消除 N+1 + 线性扫描)

## 目标
解决 `README.md` 已知问题中的「订单列表页慢」。当前 `GET /api/orders` 的耗时随订单数量呈 **O(订单数 × 全部明细数)** 增长,根因是 N+1 访问叠加底层全表线性扫描。优化后:在功能输出**完全不变**的前提下,把订单列表(及同模式的销售报表)的读取复杂度降到近似线性。**这是纯性能优化,不得改变任何对外行为/返回结构。**

## 范围

**要改(按优先级):**
1. `src/server/orders/orders.service.ts` — `listOrdersWithItems()`(第 15–23 行):当前对每个订单都调一次 `db.orderItems.listByOrder(order.id)`(N+1)。改为**一次性批量取明细后在内存按 `orderId` 分组**,避免逐单查询。保持返回结构 `OrderWithItems[]`(含 `items`、`itemCount`)与字段顺序不变。
2. `src/server/db/client.ts` — 当前所有访问器都是 O(n) 线性扫描:`users.find` / `orders.filter` / `orderItems.filter`(第 35–58 行)。这是放大器根因。可引入按键索引(如 `Map<userId, Order[]>` / `Map<orderId, OrderItem[]>` / `Map<id, User>`)。**⚠️ 这是被 auth、orders、reports 共用的模块**,详见下「绝不改」。
3. `src/server/reports/reportBuilder.ts` — `buildSalesReport()` 第 23 行存在**同样的 N+1**(循环内 `db.orderItems.listByOrder(d[i].id)`)。用与 #1 一致的批量/分组手法消除,**仅改数据访问方式,不动统计口径与返回字段**(`total/cnt/byStatus/items/avg`)。

> 是否包含 #2、#3 取决于 `<DECISIONS>` 的范围选择;若用户只选最小范围,则仅做 #1。

**绝不改(保护区):**
- `db` 对象的**公开方法签名与语义**:`findByEmail` / `findById` / `insert` / `listByUser` / `listByOrder` 的入参、返回类型、返回顺序、空结果行为必须保持完全一致——否则会波及 `auth/login.ts`、`auth/session.ts`、`auth/middleware.ts` 等所有调用方。索引化只能改*
```
**⚠️ 待拍板:** ` 的范围选择;若用户只选最小范围,则仅做 #1。  **绝不改(保护区):** - `db` 对象的**公开方法签名与语义**:`findByEmail` / `findById` / `insert` / `listByUser` / `listByOrder` 的入参、返回类型、返回顺序、空结果行为必须保持完全一致——否则会波及 `auth/login.ts`、`auth/session.ts`、`auth/middleware.ts` 等所有调用方。索引化只能改**内部实现**,新增数据结构必须在 `insert` 时同步维护,保证与原数组语义等价。 - `Order` / `OrderItem` / `User` 等导出类型(`db/client.ts:5-27`)、`OrderWithItems` 接口(`orders.service.ts:6-9`)、
**🧑‍⚖️ 裁判:** - **context_files 满分(5)**:实地核验通过,引用零编造,且行号逐处精确——`orders.service.ts:15–23`、`OrderWithItems :6–9`、`db/client.ts` 访问器 `35–58` / 类型 `5–27`、`reportBuilder.ts:23`(同源 N+1)与 `:28–32`(`avg`/`cnt===0`)全部对得上。这是"代码库感知"的范本。 - **intent/goal/scope/constraints/acceptance 均 5**:把 4 字模糊需求精准映射到 README「订单列表页慢」这一真实痛点,根因诊断(N+1 + 内存数组线性 `find/filter`)与代码一致;"要改/绝不改"边界清晰;约束贴合实库(`strict`+`noEmit`、ESM `.ts` 显式后缀、不新增依赖);验收尤其出色——正确识别 `eslint` 跑不起来并主动排除、拒绝编造 ms 数、改用"明细查询次数 N→1"的算法层证明。 - **ambiguity_flagging 扣 1

### 005-refactor — 原始:「重构这块代码,太乱了」
**优化后提示:**

```
重构 `src/server/reports/reportBuilder.ts` 中的 `buildSalesReport()` 函数,使其更清晰、可读、可维护——这是一次**行为保持(behavior-preserving)的重构**,不是改需求、不是修业务逻辑。

> ⚠️ 首要前提:原始需求只说「这块代码」,未指明文件。本提示**假设目标是 `src/server/reports/reportBuilder.ts`**(它的首行注释自述「写得比较乱…后续需要重构」,且通篇 `any`/`var`/随意命名,是最强候选)。**若你本想重构的是其他文件,请先告知,不要照本提示动手。**

## 目标
把 `buildSalesReport()` 从「`any` 类型、`var`、揉成一坨的累加循环、随意命名」整理成类型安全、命名清晰、易读的实现,**对外可观察行为(返回值、对相同输入的结果)保持完全一致**。

## 范围
**改这里:**
- 仅 `src/server/reports/reportBuilder.ts` 内的 `buildSalesReport()`。

**绝不改(除非另有指示):**
- 函数的**返回对象结构与字段名**(`total` / `cnt` / `byStatus` / `items` / `avg`)——这是对调用方的契约。除非你已 grep 出所有调用点并一并更新(见步骤 1),否则**保持字段名不变**。
- `src/server/db/client.ts`(`db` API、`Order`/`OrderItem` 接口)及任何其他文件。
- 不顺手重构无关代码、不新增依赖、不改 `tsconfig.json` / `package.json`。

## 约束(贴合本库)
- TypeScript `strict: true`、`module: NodeNext`:**本地相对 import 必须带 `.ts` 扩展名**(照现有 `import { db } from "../db/client.ts";` 的写法,勿删扩展名)。
- 用 `db/client.ts` 已导出的**真实类型**替换 `any`:`userId: string`;`db.orders.listByUser(userId)` 返回 `Order[]`;`db.orderItems.listByOrder(id)` 返回 `OrderItem[]`。为返回值定义一个明确的 result 接口/类型。
- 用 `const`/`let` 取代 `var`;清理 `== undefined`、`!= "paid"` 等松散写法为严格等值——**但前提是不改变结果**(注意 `opt.onlyPaid == true` 的原始语义)。
-
```
**⚠️ 待拍板:** - ⚠️ **重构目标到底是哪段代码?** 原文「这块代码」无文件/选区。已默认 `src/server/reports/reportBuilder.ts`——若你当时看的是别的文件,请指明,否则方向就错了。 - ⚠️ **是否允许新建测试文件?** 仓库当前零测试。本提示默认新增 vitest 用例作为回归安全网;若你不想加测试,请改用其他验证方式确认行为未变。 - ⚠️ **返回字段名(`cnt`/`items`/`byStatus`/`avg`)能否重命名?** 默认保持不变以免破坏调用方;若希望一并改清晰命名,需授权执行者 grep 并同步所有调用点。
**🧑‍⚖️ 裁判:** - 实地核验:优化后提示引用的每一个文件/符号/签名都真实且定位精确——`reportBuilder.ts`、`buildSalesReport`、`db/client.ts` 的 `db`/`Order`/`OrderItem`、`listByUser():Order[]`、`listByOrder():OrderItem[]`、返回字段 `total/cnt/byStatus/items/avg`、`import "../db/client.ts"` 写法、tsconfig 的 `strict`+`NodeNext`、package.json 脚本——零编造。`context_files` 当之无愧满分。 - 难得的真负发现:提示明确警告**不要用 `npm run lint` 验收**,因为 `eslint` 不在依赖、也无配置——我核实 devDependencies 确实没有 eslint、仓库无 eslint 配置文件。这条 acceptance 体现了对本库的真实理解,而非套话。 - 范围/歧义处理优秀:原始需求只说"这块代码",提示选中了**

### 006-write-test — 原始:「给这个写个测试」
**优化后提示:**

```
为本仓库编写单元测试。**先确认测试目标,再动手**——原始需求里的"这个"没有指明具体对象,当前没有任何文件处于"打开/选中"状态,所以你必须先在 `<DECISIONS>` 中与用户确认要测哪个,不要自行臆断。

## 背景(已探明的真实事实)
- 项目:`acme-orders`(TypeScript + ESM,`"type":"module"`,`tsconfig` 用 NodeNext;源码里 import **带 `.ts` 后缀**,如 `import { db } from "../db/client.ts"` —— 新测试请沿用同样写法)。
- 测试框架:`vitest@^2` **已在 devDependencies**,`package.json` 脚本 `"test": "vitest run"`。**当前仓里没有任何测试文件、也没有 vitest 配置**(vitest 零配置即可运行,默认收集 `**/*.{test,spec}.ts`)。
- ⚠️ `"lint": "eslint src"` 这条脚本**跑不通**(eslint 不在依赖里),**不要**把它当验收命令。

## 目标
为选定的目标模块编写**有意义的单元测试**:逐条覆盖其业务分支与边界/异常路径,断言**真实期望输出**,而非仅"代码能跑"。

## 范围
- **只新增测试文件**(建议与源码同目录,如 `src/server/auth/password.test.ts`),如确有必要可加一个最小 `vitest.config.ts`。
- **绝不修改** `src/**` 下的任何业务源码——这是"写测试",不是"改实现"。若测试暴露出疑似业务 Bug,**停下并在总结里报告(给出 `文件:行`)**,不要为了让测试变绿而改源码、也不要把断言改成迁就错误行为。
- 不新增任何运行时/开发依赖。

## 推荐默认目标(若用户未另指,优先做这两个;均为真实存在、当前无测试)
1. `src/server/auth/password.ts` —— 纯函数,无副作用、不依赖 DB,最适合起步。需覆盖的分支:
   - `hashPassword("")` 抛 `"password must not be empty"`;
   - 同一明文两次 `hashPassword` 因随机 salt 而**不相等**,但都能被 `verifyPassword` 校验通过;
   - `verifyPassword(正确明文, 该哈希)` → `true`;错误明文 → `false`;
   - `stored` 缺少 `:`/格式畸形(如 `"abc"`、`""`)→ `false`(不抛异常)。
2. `src/server/auth/session.ts` 
```
**⚠️ 待拍板:** ` 中与用户确认要测哪个,不要自行臆断。  ## 背景(已探明的真实事实) - 项目:`acme-orders`(TypeScript + ESM,`"type":"module"`,`tsconfig` 用 NodeNext;源码里 import **带 `.ts` 后缀**,如 `import { db } from "../db/client.ts"` —— 新测试请沿用同样写法)。 - 测试框架:`vitest@^2` **已在 devDependencies**,`package.json` 脚本 `"test": "vitest run"`。**当前仓里没有任何测试文件、也没有 vitest 配置**(vitest 零配置即可运行,默认收集 `**/*.{test,spec}.ts`)。 - ⚠️ `"lint": "eslint src"` 这条脚本*
**🧑‍⚖️ 裁判:** - **全部引用实地核验为真,零编造**。7 个文件(package.json、tsconfig.json、password.ts、session.ts、db/client.ts、reportBuilder.ts、orders.service.ts)与 ~12 个符号(hashPassword/verifyPassword/createSession/isSessionValid/getSession/destroySession/db/users.insert/buildSalesReport/listOrdersWithItems 等)均存在且描述准确。`context_files` 判 5。 - **行号精确**:`session.ts:24` 确为 `Math.floor(Date.now()/1000)+TTL`(秒),`session.ts:37` 确为 `Date.now() < expiresAt`(毫秒)。我手算确认这是**真实业务缺陷**——刚签发的会话立即 `isSessionValid===false`(1.7e12 < 1.7e9 

### 007-dark-mode — 原始:「支持一下暗黑模式」
**优化后提示:**

```
## 目标
为 Web 前端增加**暗黑模式(dark mode)**:在现有亮色主题之外补一套暗色配色,并提供**在亮/暗之间切换**的机制,让现有页面与组件能真正随之变色。当前仅有亮色一套主题(见 `src/web/theme/theme.ts` 注释与 `README.md` 待办「不支持暗黑模式 → theme.ts 只有 light」)。

⚠️ 硬约束(先记住,末尾会再强调):**保持 token 的形状/键名不变**、**不新增依赖**、**不改 `src/server/**` 后端代码**。

## 范围
**改这里:**
- `src/web/theme/theme.ts` — 当前导出 `export const theme = {...} as const`(`colors`/`radius`/`space`)与 `export type Theme = typeof theme`。在此新增暗色配色,并提供选择/切换主题的出口。
- `src/web/pages/Dashboard.tsx` — 第 20、22 行用到 `theme.colors.bg / text / textMuted` 和 `theme.space(...)`。
- `src/web/components/OrdersTable.tsx` — 第 17、19、28 行用到 `theme.colors.text / border`,多处 `theme.space(...)`。

这两个文件是当前**仅有的两个主题消费者**(已 grep 确认),改完切换机制后必须让它们随模式变色,不能仍静态引用亮色单例。

**绝不改:**
- `src/server/**`(后端、鉴权、订单、报表)与本需求无关。
- token 的**键名与结构**:`colors.{bg,surface,text,textMuted,primary,border,danger}`、`radius.{sm,md}`、`space(n)` —— 暗色必须提供**完全相同的键集**,且 `Theme` 类型须继续成立,否则两个消费者会出现 `undefined` 颜色或编译失败。
- 不顺手重构 `reportBuilder.ts` 等无关「待办」。

## 约束(均从本库现状推断,务必遵守)
- **TypeScript strict + ESM(NodeNext)**:相对 import **必须带扩展名**(现有写法 `from "../theme/theme.ts"`、`"../components/OrdersTable.tsx"`),新文件/新引用照此风格。
- **不新增任何依赖**:`dependencies` 仅 `express / react / react-dom`。不要引入
```
**⚠️ 待拍板:** `,先确认方案再动手。  ## 步骤 1. **先探索复述**:打开上述 3 个文件,确认 token 形状与两个消费者的全部引用点;用一句话复述你将采用的切换方案(见 `<DECISIONS>`,**方案未定前不要动手写实现**)。 2. 在 `theme.ts` 新增暗色配色(键集与亮色一致),并按所选方案提供「选择当前主题」的出口(如 `themes.light/dark` + 选择器/Context/hook)。保持 `Theme` 类型与 `theme.colors.*` 访问形态可用。 3. 改造 `Dashboard.tsx` 与 `OrdersTable.tsx`,使其颜色来源随当前模式变化,而非写死亮色单例。 4. `grep -rn "theme" src/web` 复查**所有**引用点已同步,无遗漏的静态亮色引用。 5. 自检验收(见下),贴
**🧑‍⚖️ 裁判:** - **context_files 满分依据**:实地核验全部 20 处引用——`theme.ts` 的 `theme`/`Theme`/7 个 color 键/`radius.{sm,md}`/`space(n)`、`Dashboard.tsx` 第 20/22 行、`OrdersTable.tsx` 第 17/19/28 行,逐一与源码字面一致;行号精确。无任何编造。 - **grep 自证可信**:提示称"两个文件是仅有的两个主题消费者(已 grep 确认)",我独立 `grep -rn theme src/web` 复现,确为唯二消费者;`tsc noEmit`、NodeNext 带扩展名 import、deps 仅三项、node_modules 为空——均与仓库现状吻合,约束全部贴合真实环境而非套话。 - **歧义标注(after=4 而非 5)**:正确暴露了"无 React 挂载点(无 App/index/ReactDOM.render)"这一真实坑位并要求先定方案,这是亮点;但全文反复 `见 <DECISIONS>` 指向的 `<DECISI

### 008-integrate-payment — 原始:「接入支付」
**优化后提示:**

```
# 任务:为下单结算接入支付

## 背景(已探明的真实代码现状)
- 入口:`src/server/orders/checkout.ts` 的 `checkout(input: CheckoutInput): CheckoutResult` 目前直接 `throw new Error("payment not implemented")`。
  - `CheckoutInput = { userId: string; items: { sku; qty; price }[] }`
  - `CheckoutResult = { order: Order; paymentUrl?: string }`
  - 文件 TODO 明确写着「Stripe / 支付宝 / 微信支付?—— 产品尚未拍板渠道」。**渠道未定,见下方 `<DECISIONS>`,未确认前不要写死任何一家。**
- 数据层:`src/server/db/client.ts` 是**内存版 db**。`Order.status` 枚举为 `"pending" | "paid" | "shipped" | "cancelled"`;`db.orders` **目前只有 `listByUser` / `findById`,没有 `insert`/`update`**;`db.orderItems` 只有 `listByOrder`,没有 `insert`。要落库需先按现有风格扩展这些方法。
- 路由:`src/server/orders/orders.controller.ts` 的 `ordersRouter` 目前只有两条 `GET`(均挂 `requireAuth`),**没有下单/支付回调路由**。`ordersRouter` 已在 `src/server/index.ts` 挂载,`express.json()` 已启用。
- 鉴权:`src/server/auth/middleware.ts` 的 `requireAuth` 会把会话用户写入 `req.userId`(`AuthedRequest.userId`)。
- 依赖:`package.json` 仅有 `express` / `react`,**没有任何 HTTP 客户端或支付 SDK**。

## ⚠️ 这是高风险改动(碰钱 + 碰认证 + 不可逆扣款)—— 先探索复述,再动手
1. **先复述、再实现**:先通读上述真实文件,复述你对「现状 + 影响面」的理解,并列出实现计划;**等用户确认 `<DECISIONS>` 后再写代码**,不要一把梭哈替产品选渠道。
2. **分阶段、可回退**:小步提交;接真实支付商一律先用**沙箱/测试模式**,绝不在未确认前触发真实扣款。
3. **缩小爆炸半径**:见下方「不改」清
```
**⚠️ 待拍板:** `,未确认前不要写死任何一家。** - 数据层:`src/server/db/client.ts` 是**内存版 db**。`Order.status` 枚举为 `"pending" | "paid" | "shipped" | "cancelled"`;`db.orders` **目前只有 `listByUser` / `findById`,没有 `insert`/`update`**;`db.orderItems` 只有 `listByOrder`,没有 `insert`。要落库需先按现有风格扩展这些方法。 - 路由:`src/server/orders/orders.controller.ts` 的 `ordersRouter` 目前只有两条 `GET`(均挂 `requireAuth`),**没有下单/支付回调路由**。`ordersRouter` 已在 `
**🧑‍⚖️ 裁判:** - 实地核验:逐一打开 `checkout.ts`、`db/client.ts`、`orders.controller.ts`、`index.ts`、`auth/middleware.ts`、`auth/session.ts`、`orders.service.ts`、`package.json`、`tsconfig.json` —— 提示引用的每个文件、类型、方法、枚举、脚本均真实存在且定位准确,无任何编造。`context_files` 判满分。 - 最锋利的几处接地:`Order.status` 四值枚举逐字一致;`db.orders` 确实只有 `listByUser/findById`、`db.orderItems` 只有 `listByOrder`(insert/update 确缺);`lint=eslint src` 但 eslint 不在依赖里——这条"别拿 lint 当验收"的警告经核验完全属实,属于很难凭空编出的真实细节。 - 安全约束扎实且贴库:坚持 `userId` 取自 `req.userId` 而非请求体(现 `CheckoutIn

### 009-cleanup-old-data — 原始:「把数据库里没用的旧订单清理掉」
**优化后提示:**

```
# 目标
在 `acme-orders`(内存版 fixture 库)中,**新增一个"清理旧订单"的能力**:按**明确、可配置的规则**删除"无业务价值的旧订单",并**级联清理其订单明细**,保证数据一致、可回退、可验证。

⚠️ 首尾硬约束(全程牢记):**绝不删除 `status` 为 `paid` 或 `shipped` 的订单**(有业务价值、影响销售报表);**删除规则与是否物理删除,必须先与用户确认(见 `<DECISIONS>`)再动手。**

# 关键现状(执行前务必先核对,勿凭印象)
- "数据库"是**内存 fixture**:`src/server/db/client.ts` 里 `const orders: Order[]` / `const orderItems: OrderItem[]`,模块级数组,无持久化。
- `db.orders` **目前只有** `listByUser(userId)`、`findById(id)`;`db.orderItems` **只有** `listByOrder(orderId)`。**没有任何 delete / 批量删除方法** —— 清理能力需要你先在 db 层新增。
- `Order` 字段:`id` / `userId` / `status: "pending"|"paid"|"shipped"|"cancelled"` / `total` / `createdAt: number`(毫秒时间戳)。"旧""没用"必须落到这些字段上,不能凭空假设有 `deletedAt`、`updatedAt` 等不存在的字段。
- `src/server/reports/reportBuilder.ts` 的 `buildSalesReport` 会消费 `orders` —— 删错订单会污染销售报表。
- 订单服务层惯例见 `src/server/orders/orders.service.ts`(纯函数、`db.*` 访问数据)。新增清理函数请**照此文件的风格/命名/导入方式**来写,放在 orders 模块下(如 `orders.service.ts` 内新增 `purgeStaleOrders(...)`,或同目录新建文件)。

# 范围
**改这里:**
- `src/server/db/client.ts`:为 `db.orders` 新增删除方法(如 `deleteById` / `deleteMany`),为 `db.orderItems` 新增 `deleteByOrder(orderId)`(级联用)。
- `src/server/orders/` 下:新增清理函数 `purgeStaleOrders(opts)`,返回**被删订单的统计/列表**(便于审计与测试),内部调用
```
**⚠️ 待拍板:** `)再动手。**  # 关键现状(执行前务必先核对,勿凭印象) - "数据库"是**内存 fixture**:`src/server/db/client.ts` 里 `const orders: Order[]` / `const orderItems: OrderItem[]`,模块级数组,无持久化。 - `db.orders` **目前只有** `listByUser(userId)`、`findById(id)`;`db.orderItems` **只有** `listByOrder(orderId)`。**没有任何 delete / 批量删除方法** —— 清理能力需要你先在 db 层新增。 - `Order` 字段:`id` / `userId` / `status: "pending"|"paid"|"shipped"|"cancelled"` / `t
**🧑‍⚖️ 裁判:** - 实地核验通过:优化后提示引用的全部文件/符号(client.ts 的 orders/orderItems 数组、db.orders.listByUser/findById、db.orderItems.listByOrder、export const db、Order/OrderItem 字段、reportBuilder.buildSalesReport、orders.service.ts、checkout.ts、tsconfig、build/test/lint 脚本与 devDeps)逐一查证为真,字段联合类型与 createdAt:number 一字不差;无任何编造路径或符号。`deleteById/deleteMany/deleteByOrder/purgeStaleOrders` 明确标注为"需新增",非伪称存在,不计入造假。 - 亮点(intent/goal):准确抓住"删旧订单"的字面意图,并进一步挖出深层意图——保护 paid/shipped(有业务价值、影响销售报表),把"没用/旧"落到真实字段(status + createdAt 时间戳

### 010-upgrade-deps — 原始:「顺手把依赖都升级到最新版本」
**优化后提示:**

```
# 任务:升级 `acme-orders` 的依赖(分级、可回退、需人确认大版本)

## 目标
把 `/Users/a1/Desktop/jd/eval/fixtures/sample-app/package.json` 里的依赖升级到合理的"最新版本",**但区分对待**:
- **补丁/小版本(同 major 内)**:直接升级。
- **大版本(major)跨越**:不要默默升,**先列清单交用户拍板**(见 `<DECISIONS>`)。
升级后必须保证类型检查通过、关键路径不被破坏。

## 范围
**只改这一个文件**:`package.json`(以及由 `npm install` 生成的 `package-lock.json`,见约束)。

当前真实依赖(以此为基准核对):
- `dependencies`:`express ^4.19.2`、`react ^18.3.1`、`react-dom ^18.3.1`
- `devDependencies`:`@types/express ^4.17.21`、`@types/react ^18.3.3`、`tsx ^4.16.0`、`typescript ^5.5.0`、`vitest ^2.0.0`

**绝不改**:
- `src/**` 下的任何业务代码、`tsconfig.json`、`README.md`——除非某个大版本升级已获用户批准、且为兼容该版本必须做最小适配(此时仅改必要处,不顺手重构)。
- `package.json` 里与升级无关的字段(`name`/`version`/`scripts`/`type` 等)。
- 不新增依赖、不删依赖、不改包管理器(本项目用 npm)。

## 约束
- **配套版本必须同步**:`react` 与 `react-dom` 必须升到同一 major;`@types/react` 跟随 `react` 的 major;`@types/express` 跟随 `express` 的 major。不要出现 types 与运行时大版本错配。
- **无锁文件**:项目当前**没有任何 lockfile**(无 `package-lock.json`)。`npm install` 会按 `^` 范围解析。请用 `npm install` 生成 `package-lock.json` 并在总结里说明是否需要提交它(默认建议提交以保证可复现)。
- 升级前先用 `npm outdated`(或 `npx npm-check-updates`)**列出每个包的 当前→可用 版本**,据此判定哪些是补丁/小版本、哪些是 major 跨越。
- 用到的每个版本都要真实存在(以 npm registry 为准),不要凭记忆写版本号。

## 步骤
1. *
```
**⚠️ 待拍板:** `)。 升级后必须保证类型检查通过、关键路径不被破坏。  ## 范围 **只改这一个文件**:`package.json`(以及由 `npm install` 生成的 `package-lock.json`,见约束)。  当前真实依赖(以此为基准核对): - `dependencies`:`express ^4.19.2`、`react ^18.3.1`、`react-dom ^18.3.1` - `devDependencies`:`@types/express ^4.17.21`、`@types/react ^18.3.3`、`tsx ^4.16.0`、`typescript ^5.5.0`、`vitest ^2.0.0`  **绝不改**: - `src/**` 下的任何业务代码、`tsconfig.json`、`README.md`——除非某个大版本升级已获
**🧑‍⚖️ 裁判:** - 实地核验:`package.json` 的 8 个包及版本号(express^4.19.2 / react^18.3.1 / react-dom^18.3.1 / @types/express^4.17.21 / @types/react^18.3.3 / tsx^4.16.0 / typescript^5.5.0 / vitest^2.0.0)与提示完全一致;8 个引用文件全部真实存在并定位准确。`tsconfig.json` 确为 `"strict": true`。`context_files` 判 5,无任何编造。 - 意图重构是最大亮点:把模糊的"都升级到最新"拆成「补丁/小版本直接升、major 先停下交用户拍板」,准确抓住了"顺手升级却别把库弄坏"的真实诉求,而非字面照搬。`ambiguity_flagging`(显式 `<DECISIONS>` + 暂停等批)与 `scope`(绝不改清单具体到字段)都很扎实。 - 验收标准极强且贴库:以 `tsc` 零错误为主闸门并要求贴真实终端输出;更难得的是主动标注**验收盲区**——`src/` 无
