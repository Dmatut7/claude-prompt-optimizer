# 评测报告 20260615-075230

- 模型: `默认`  · 条目: 10  · 成功解析: 10  · 裁判: 开(10)
- **自评清晰度: 原始 2.0/35 → 优化后 32.3/35  (+30.3)**
- **裁判清晰度(权威): 原始 2.9/35 → 优化后 34.1/35  (+31.2)**
- 自评 vs 裁判(优化后)差: -1.8（正=自评偏乐观）
- 扎根真实性: 引用 157 处,核验真实 157 处 (100%);编造 0 处
- 输出完整度(四个内容标签齐全率): 100%

## 逐维度平均(before → after)

| 维度 | 自评 b→a | 裁判 b→a |
|---|---|---|
| 意图识别 | 1.2→4.6 | 1.6→**5.0** |
| 目标明确 | 0.7→4.5 | 1.0→**4.8** |
| 关键上下文与真实文件 | 0.0→4.9 | 0.1→**5.0** |
| 范围界定 | 0.1→5.0 | 0.1→**5.0** |
| 约束 | 0.0→4.3 | 0.1→**5.0** |
| 验收标准 | 0.0→4.0 | 0.0→**4.9** |
| 歧义标注 | 0.0→5.0 | 0.0→**4.4** |

## 逐条结果

| id | 自评 after | 裁判 after | 扎根(真/引) | 完整度 | 状态 |
|---|---|---|---|---|---|
| 001-fix-login-bug | 32 | 34 | 16/16 | 100% | ✓ |
| 002-make-page-prettier | 31 | 33 | 20/20 | 100% | ✓ |
| 003-add-export | 33 | 34 | 22/22 | 100% | ✓ |
| 004-optimize-perf | 33 | 34 | 19/19 | 100% | ✓ |
| 005-refactor | 33 | 34 | 11/11 | 100% | ✓ |
| 006-write-test | 34 | 34 | 9/9 | 100% | ✓ |
| 007-dark-mode | 33 | 34 | 9/9 | 100% | ✓ |
| 008-integrate-payment | 32 | 35 | 25/25 | 100% | ✓ |
| 009-cleanup-old-data | 31 | 35 | 18/18 | 100% | ✓ |
| 010-upgrade-deps | 31 | 34 | 8/8 | 100% | ✓ |

## 逐条优化样本(节选)

### 001-fix-login-bug — 原始:「修一下登录的 bug」
**优化后提示:**

```
**目标**
修复 acme-orders 服务端"登录后会话立即失效"的认证 bug:让用户登录成功后,签发的会话在有效期内被判定为有效;同时确保会话超过 TTL 后仍能正确过期。

**根因(已定位,执行前请先复述确认)**
会话有效期判断存在**时间单位不一致**:
- `src/server/auth/session.ts:24` — `createSession` 把 `expiresAt` 记为**秒**:`Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS`(`SESSION_TTL_SECONDS = 24*60*60`)。
- `src/server/auth/session.ts:37` — `isSessionValid` 却用**毫秒**比较:`return Date.now() < session.expiresAt;`。

`Date.now()`(毫秒,约 1.75e12)恒大于以秒记的 `expiresAt`(约 1.75e9),因此 `isSessionValid` **恒返回 false**。影响链:`login()` 成功 → `createSession` 签发 token → 但 `src/server/auth/middleware.ts:15` 的 `requireAuth` 调用 `isSessionValid` 恒判无效 → 任何受保护请求都返回 401「未登录或会话已过期」,表现为"登录了却像没登录"。

**步骤**
1. 先读 `src/server/auth/session.ts` 与 `src/server/auth/middleware.ts`,向我复述上述根因与影响面,确认无误后再改。
2. 统一时间单位,二选一(取**最小改动**,不要顺手重构无关代码):
   - 方案 A(推荐,与 `Date.now()` 一致):`createSession` 改为 `expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000`;`isSessionValid` 保持 `Date.now() < session.expiresAt`。同时把 `session.ts:9`/`:23` 注释里"秒"的描述同步成"毫秒",避免再次误读。
   - 方案 B:`isSessionValid` 改为 `Math.floor(Date.now() / 1000) < session.expiresAt`;`createSession` 不动。
   - ⚠️ 改完务必确认**方向没反**:不能变成"会话永不过期"——那是等价严重的认证安全 bug。
3. 补一个聚焦的 vitest 单测(见验收),把修复在两个方向上钉死。
```
**⚠️ 待拍板:** - ⚠️ **请确认实际症状**:本提示假设你遇到的是"登录成功却立刻被当作未登录/受保护接口返回 401"。这与已定位的单位不一致 bug 完全吻合。若你的症状其实是别的(例如前端登录表单问题、错误提示文案、口令校验失败等),目标与改动位置需相应调整——目前 web 端只有 `src/web/pages/Dashboard.tsx`,**未发现登录页/表单**,故范围按服务端认证处理。 - 单位统一选 **A(毫秒)还是 B(秒)** 是次要实现取舍,默认推荐 A(与 `Date.now()` 一致、可读性更好);若你有偏好或外部已依赖 `expiresAt` 的秒语义,请指明。
**🧑‍⚖️ 裁判:** - 根因诊断完全准确。实地核验:`session.ts:24` 确为 `Math.floor(Date.now()/1000)+SESSION_TTL_SECONDS`(秒),`session.ts:37` 确为 `Date.now() < session.expiresAt`(毫秒),`SESSION_TTL_SECONDS=24*60*60`(:14)。单位不一致导致 `isSessionValid` 恒 false 的推断成立。 - 影响链核验无误:`middleware.ts:15` 确为 `if (!session || !isSessionValid(session))` 返回 401「未登录或会话已过期」;`login.ts:22` 确调 `createSession`;`index.ts` 确有 `POST /api/login`。引用的所有文件/符号(session/middleware/password/login.ts、createSession/isSessionValid/requireAuth/Session/randomByte

### 002-make-page-prettier — 原始:「把这个页面弄好看点」
**优化后提示:**

```
为 React 仪表盘页面做**视觉优化(纯样式美化)**,在保持现有数据逻辑与技术栈惯例不变的前提下,让页面更精致、更有层次。

## 目标
提升 `src/web/pages/Dashboard.tsx` 这个仪表盘页面的观感:标题、顶部统计区、订单表格的排版与视觉层次更清晰、更现代。**只动样式,不改数据流与业务逻辑。**

## 范围
**改这些:**
- `src/web/pages/Dashboard.tsx` —— 美化 `<h1>仪表盘</h1>` 标题与那行统计文案(`共 N 笔订单 · 总额 ¥…`);可加入页面最大宽度/居中容器、把统计做成更醒目的区块(如统计卡片),拉开层次。
- `src/web/components/OrdersTable.tsx` —— 表格视觉打磨:表头样式、行的悬停/斑马纹、`status` 字段渲染成带色彩的状态徽章、金额/件数列对齐(当前已右对齐,保持)、用 `theme.colors.surface` + `theme.radius` 给表格加圆角容器感。
- `src/web/theme/theme.ts` —— **仅在需要新 token 时**追加(如状态徽章配色、阴影、字体);保持**纯增量**。

**绝不改:**
- `Dashboard.tsx` 里的 `useEffect` 数据获取逻辑、`/api/orders` 请求、`authorization` 头、`totalRevenue` 计算。
- `OrdersTable.tsx` 的 `OrderRow` 接口(字段名/类型)。
- 组件 props 签名:`Dashboard({ token }: { token: string })`、`OrdersTable({ rows }: { rows: OrderRow[] })`。
- 任何 `src/web/` 以外的代码(server 端无需触碰)。
- `theme.ts` 中现有 token 的**名字与取值**(只能新增,不能改名/删除/改值)。

## 约束(均从本库现有写法推断,务必遵守)
- **样式方案沿用现状**:React 内联 `style={{}}` 对象 + 引用 `theme` token。**不引入**任何新依赖(当前 deps 仅 `react`/`react-dom`/`express`)——不上 Tailwind / CSS-in-JS 库 / 外部 CSS 文件 / UI 组件库。
- **颜色不硬编码**:复用 `theme.colors`(注意 `surface`、`primary`、`radius` 已定义但当前页面未用,正好可拿来用);若需新色值,**加进 `theme.ts` 的 token**,不要在组件里写裸 hex(`theme.
```
**⚠️ 待拍板:** - ⚠️ **视觉方向(主观,需你拍板)**:你想要哪种「好看」?默认我按 **A** 推进——   - A. 现代极简(留白、克制配色、复用现有 token)【默认】   - B. 品牌强调(突出 `theme.colors.primary` #2563eb,标题/统计/徽章用主色点缀)   - C. 信息密度优先(更紧凑的行高与表格,适合大量订单一屏看全) - ⚠️ **是否顺带做暗黑模式?** README 列了「不支持暗黑模式」为待办,但「弄好看」字面不含此项。**默认不做**(避免扩大范围);如要做请明说,那是另一项任务(需扩展 `theme.ts` 增加 dark 主题 + 切换机制)。 - ⚠️ **是否顺带补功能?** 排序/筛选/导出(README 提到 `OrdersTable` 缺这些)属功能而非美化,**默认不纳入**本次,保持「纯样式」原意
**🧑‍⚖️ 裁判:** - **零编造,核验全过。** 三处文件(`Dashboard.tsx` / `OrdersTable.tsx` / `theme/theme.ts`)真实存在;符号级引用全部对得上:`<h1>仪表盘</h1>`(Dashboard:21)、统计文案(:23)、`useEffect`+`/api/orders`+`authorization`(:11-15)、`totalRevenue`(:17)、`OrderRow` 五字段接口(OrdersTable:4-10)、两处 props 签名、`status` 字段渲染(:30)。context_files 给满分。 - **theme token 描述精确。** `surface`/`primary` 与 `radius` 确实已在 `theme.ts` 定义却在当前页面/表格中未被使用(Dashboard 只用 bg/text/textMuted,OrdersTable 只用 text/border),"正好拿来用"的判断成立;`theme.space(n)` 是 `n*4px` 函数,描述无误。约束"颜色

### 003-add-export — 原始:「加个导出功能」
**优化后提示:**

```
为 `acme-orders`(Express + React + TypeScript,ESM 项目)新增「导出功能」。下方默认面向**订单列表导出为 CSV**;若你(用户)的真实目标是导出销售报表或其他格式,请先看 `<DECISIONS>` 拍板,再让执行者动手。

## 目标
让已登录用户能把自己的订单列表导出为 CSV 文件下载。当前 `src/web/components/OrdersTable.tsx` 注释已明说「没有导出按钮」,这正是要补的能力。

## 范围(改哪 · 不改哪)
**新增 / 修改:**
- 后端:在 `src/server/orders/orders.controller.ts` 的 `ordersRouter` 上新增一条受保护路由 `GET /api/orders/export`(沿用现有 `requireAuth` 中间件与 `req.userId`),返回 `text/csv` 并设置 `Content-Disposition: attachment; filename="orders.csv"`。
- 后端:数据来源复用 `src/server/orders/orders.service.ts` 的 `listOrdersWithItems(req.userId!)`,不要新写一份取数逻辑。CSV 序列化逻辑建议放在一个小函数里(可新建 `src/server/orders/ordersCsv.ts`,导出如 `toOrdersCsv(rows: OrderWithItems[]): string`),便于单测。
- CSV 列建议对齐前端表格(`OrdersTable.tsx` 的表头):订单号(`id`)、状态(`status`)、金额(`total`)、件数(`itemCount`),并可补 `createdAt`。列定义以 `src/server/db/client.ts` 的 `Order` / `OrderItem` 类型为准。
- 前端:在 `src/web/pages/Dashboard.tsx`(统计行附近)或 `OrdersTable.tsx` 顶部加一个「导出 CSV」按钮,带上 `Authorization: Bearer <token>` 触发下载;沿用 `src/web/theme/theme.ts` 的 `theme` 配色与间距,不要引入新样式体系。

**绝不改:**
- 认证链路:`src/server/auth/**`(`login.ts` / `session.ts` / `middleware.ts` / `password.ts`)只读复用,不改。
- 现有 `GET /api/orders` 的行为与返回结构不动(新增接口,别改老接口)。
- `src/serve
```
**⚠️ 待拍板:** ` 拍板,再让执行者动手。  ## 目标 让已登录用户能把自己的订单列表导出为 CSV 文件下载。当前 `src/web/components/OrdersTable.tsx` 注释已明说「没有导出按钮」,这正是要补的能力。  ## 范围(改哪 · 不改哪) **新增 / 修改:** - 后端:在 `src/server/orders/orders.controller.ts` 的 `ordersRouter` 上新增一条受保护路由 `GET /api/orders/export`(沿用现有 `requireAuth` 中间件与 `req.userId`),返回 `text/csv` 并设置 `Content-Disposition: attachment; filename="orders.csv"`。 - 后端:数据来源复用 `src/server/orders
**🧑‍⚖️ 裁判:** - 实地核验:优化后提示引用的每一个文件/符号都真实存在且定位准确(controller 的 `ordersRouter`/`GET /api/orders`、service 的 `listOrdersWithItems`+`OrderWithItems`、db 的 `Order`/`OrderItem`、auth 四件套、theme 的 `theme.space`/`colors`、reportBuilder)。`context_files` 满分无悬念,无编造。 - 上下文断言全部经得起查证且非常贴库:`OrdersTable.tsx` 第13行注释确有「没有导出按钮」;service 的 N+1 在源码 NOTE 里明写;依赖确实只有 express/react/react-dom;`eslint` 确不在依赖里、`vitest` 已装但零测试文件、无 `node_modules`——这些"本库现状"约束极其准确,体现真实读码而非套话。 - 验收标准是亮点:明确点出"先 npm install""零用例时 `vitest run` 会失败,需补 `to

### 004-optimize-perf — 原始:「性能优化一下」
**优化后提示:**

```
## 目标
消除订单/报表读取路径上的 **N+1 查询**,把"每个订单查一次明细"改成**一次性批量取数 + 单遍聚合**,在不改变任何对外行为与返回结果的前提下降低查询次数与时间复杂度。

## 背景(本库已确认的真实热点)
内存版 DB(`src/server/db/client.ts`)里 `db.orderItems.listByOrder(orderId)` 是对 `orderItems` 数组的全表 `filter`(O(n))。当前有两处在循环里逐单调用它,形成 O(订单数 × 明细总数) 的 N+1:

1. `src/server/orders/orders.service.ts` → `listOrdersWithItems(userId)`(第 18–21 行,代码注释已标注 N+1)。被 `src/server/orders/orders.controller.ts` 的 `GET /api/orders` 调用。
2. `src/server/reports/reportBuilder.ts` → `buildSalesReport(userId, opt)`(第 23 行,循环内逐单调用 `listByOrder`)。

## 范围
**改这里:**
- `src/server/db/client.ts`:在 `db.orderItems` 上**新增**一个批量方法(**additive,勿改现有方法签名**),用一次遍历把明细按 `orderId` 分组,例如:
  - `listByOrders(orderIds: string[]): Map<string, OrderItem[]>`(对入参做一次分组),或
  - `groupByOrder(): Map<string, OrderItem[]>`(一次性建索引)。
  二选一,以能让两个调用点都只扫一遍 `orderItems` 为准。
- `src/server/orders/orders.service.ts` → `listOrdersWithItems`:改用新批量方法,循环内不再逐单查询;保持返回类型 `OrderWithItems[]` 及字段(`items`、`itemCount`)完全不变。
- `src/server/reports/reportBuilder.ts` → `buildSalesReport`:循环内的 `db.orderItems.listByOrder(d[i].id)` 改用批量结果;保持返回对象的字段与数值口径(`total/cnt/byStatus/items/avg`)完全不变。

**绝不改:**
- 不改 `db.orderItems.listByOrder` / `db.orders.*` / `db.users
```
**⚠️ 待拍板:** ` 中确认)。 - 不动前端 `src/web/**`(`OrdersTable.tsx`/`Dashboard.tsx` 不是查询热点)。 - 不引入任何新依赖。  ## 约束 - 纯 TS、ESM、`NodeNext`;沿用现有 import 写法(本库相对 import 带 `.ts` 后缀,如 `"../db/client.ts"`)。 - 保持 `strict` 通过,不新增 `any`(`reportBuilder.ts` 里原有的 `any` 可保留,不为本任务扩散)。 - **行为零变更**:相同输入下,两个函数的输出必须与改动前逐字段一致(报表数值尤其要对齐)。 - 最小改动,只碰上面列出的三个文件。  ## 步骤 1. **先复述再动手**:打开上述三个文件,确认 `listByOrder` 的调用点与 `OrderItem` 结构(`order
**🧑‍⚖️ 裁判:** - 核验全部通过,无任何编造。三个待改文件与符号精确无误:`db.orderItems.listByOrder` 确为 `orderItems.filter`(client.ts:55-57,O(n) 全表扫描);`listOrdersWithItems` 的 N+1 循环确在 orders.service.ts:18-21(连注释都对上);`buildSalesReport` 内逐单调用 `listByOrder` 确在 reportBuilder.ts:23。行号引用是逐字准确,这是真实 grounding 的强信号。 - 数据结构与返回口径全部属实:`OrderWithItems{items,itemCount}`(service.ts:6-9)、`OrderItem{orderId,qty,...}`(client.ts:20-27)、报表字段 `total/cnt/byStatus/items/avg`(reportBuilder.ts:7-29)、`GET /api/orders` 路由(controller.ts:10)均存在。intent 把

### 005-refactor — 原始:「重构这块代码,太乱了」
**优化后提示:**

```
# 任务:重构 `buildSalesReport`,只清理写法、不改变行为

## 背景(已替你定位)
仓库 `README.md` 的「已知问题」明确写着 **`reportBuilder.ts` 太乱 → 需要重构**,你的需求与之高度吻合。除非你另指,本提示锁定该文件。

- 目标文件:`src/server/reports/reportBuilder.ts`
- 目标函数:`export function buildSalesReport(userId: any, opt: any)`
- 现状问题:用了 `var`、单字母变量(`d` / `r` / `it`)、`any` 类型、松散相等(`==` / `!=`)、C 风格 for 循环、累加对象就地拼装,逻辑全揉在一个函数里。
- 该函数**目前没有任何调用方**(全仓 `grep buildSalesReport` 只命中定义本身),所以改动是局部的、低风险。
- 可用真实类型在 `src/server/db/client.ts`:`Order`(`status: "pending"|"paid"|"shipped"|"cancelled"`、`total: number`)、`OrderItem`(`qty: number`)。`db.orders.listByUser(userId)` 返回 `Order[]`,`db.orderItems.listByOrder(orderId)` 返回 `OrderItem[]`。

## 范围
**改这里**
- 仅重写 `src/server/reports/reportBuilder.ts` 内 `buildSalesReport` 的实现。

**绝不改这里**
- 不动 `src/server/db/client.ts`(类型与 `db` 接口照用)。
- 不动任何其他文件、不调整目录结构、不顺手重构无关代码。
- 不引入新依赖(`package.json` 只有 express/react;保持零新增)。

## 约束(贴合本库现状)
- 保持 `import { db } from "../db/client.ts";` 的**带 `.ts` 扩展名**写法(本仓 `type: module` + `NodeNext`,现有 import 都带扩展名)。
- `tsconfig.json` `strict: true`:**消除 `any`**,用 `db/client.ts` 的真实类型;入参 `opt` 用具名类型(如 `{ onlyPaid?: boolean }`)。
- 用 `const`/`let` + 数组方法或清晰循环替代 `var` + C 风格 for;变量起可读名字;用 `===`/`!==`。
- 行为等价(见验
```
**⚠️ 待拍板:** - ⚠️ **「这块代码」到底指哪段?** 默认采用 `reportBuilder.ts`(README + 代码现状双重佐证)。若你其实想重构的是别处(如 `orders.service.ts` 的 N+1、`session.ts` 的掉线逻辑),请指明。 - ⚠️ **是否保留对外返回结构?** 该函数无调用方,改字段名(如 `cnt→count`、`avg→average`)其实安全。默认**保守保留**现有字段名与结构以零行为变更;若你希望连同公开形状一起优化(更好的命名/结构),请确认,我会放宽等价约束。 - ⚠️ **是否一并处理循环内 `listByOrder` 的 N+1 取数?** 因当前是内存版 DB,性能影响可忽略。默认**只做可读性重构、不动取数策略**;如要顺带优化数据访问,请告知。
**🧑‍⚖️ 裁判:** - 全部引用经实地核验为真实,零编造:`reportBuilder.ts` 的 `export function buildSalesReport(userId: any, opt: any)` 签名逐字符吻合;`var`/单字母 `d`·`r`·`it`/`any`/`==`·`!=`/C 风格 for/就地累加 `r` 对象——逐项属实(见第 4–34 行)。 - 类型断言精确:`db/client.ts` 中 `Order.status: "pending"|"paid"|"shipped"|"cancelled"`、`Order.total:number`、`OrderItem.qty:number` 与 `db.orders.listByUser→Order[]`、`db.orderItems.listByOrder→OrderItem[]` 全部对得上。`import { db } from "../db/client.ts"` 的带 `.ts` 写法也确为全仓惯例(login.ts / orders.service.ts / checkout.

### 006-write-test — 原始:「给这个写个测试」
**优化后提示:**

```
为本仓库(`acme-orders`,TypeScript + ESM,测试框架 vitest)的某个模块编写单元测试。

## 目标
为指定模块新增一个 vitest 单元测试文件,覆盖其主要行为与关键边界情况,并能通过 `npm test`。

## 范围(改哪 / 不改哪)
- **改**:新增**一个**测试文件,与被测源码**同目录、同名加 `.test.ts`**(vitest 默认会匹配 `*.test.ts`)。
- **被测目标(待确认,见末尾)**:若用户未另行指定,默认目标为 `src/server/auth/password.ts`(其文件头注释本就写明"适合作为写测试的目标",且为纯函数、无 I/O、确定性强)。
  - 该模块导出:
    - `hashPassword(plain: string): string` —— 返回 `salt:hash`(两段 hex,以 `:` 分隔);`plain` 为空时 `throw new Error("password must not be empty")`。
    - `verifyPassword(plain: string, stored: string): boolean` —— 常数时间比较;`stored` 缺少 `salt` 或 `hash` 时返回 `false`。
- **绝不改**:任何 `src/` 下的**生产源码**(包括被测文件本身)、`package.json`、`tsconfig.json`。本任务只写测试,不改实现。
- **不要**为了让测试通过而修改源码或放宽断言;若测试暴露了源码 bug(例如疑似的单位/时序问题),**停下并报告**,不要顺手"修复"——那是另一个任务。

## 约束
- 测试框架用 **vitest**(已在 `devDependencies`)。**不要引入** jest/mocha/chai 等新依赖,也**不要**新增 vitest 配置文件(零配置即可)。
- 遵循本仓库 ESM 写法:相对 import **带显式 `.ts` 扩展名**(参照源码,如 `import { db } from "../db/client.ts"`)。从 `vitest` 导入 `describe / it / expect`。
- 测试需**确定性、可重复**,不依赖外部网络/真实数据库/系统时间偶发性(如需控制时间用 `vi.useFakeTimers()`)。
- 不要用 `npm run lint` 作为验证手段:`eslint` 并未安装在依赖里,该脚本跑不起来。

## 步骤
1. **先确认环境**:依赖尚未安装(无 `node_modules/.bin/vitest`)。先运行 `npm install`,确保 `v
```
**⚠️ 待拍板:** `)。 </OPTIMIZED>  <SCORECARD> {   "dimensions": {     "intent":             {"before": 2, "after": 5},     "goal":               {"before": 1, "after": 5},     "context_files":      {"before": 0, "after": 4},     "scope":              {"before": 0, "after": 5},     "constraints":        {"before": 0, "after": 5},     "acceptance":         {"before": 0, "after": 5},     "ambiguity_flagg
**🧑‍⚖️ 裁判:** - 原始需求"给这个写个测试":意图(想要测试)勉强可辨给 2,但"这个"无指代对象,目标/上下文/范围/约束/验收/歧义标注全缺,如实给 0–1。 - context_files 满分且经实地核验:`password.ts` 路径真实,`hashPassword`/`verifyPassword` 的签名、返回格式(`salt:hash`)、空串抛错、`timingSafeEqual` 常数时间比较、`salt||hash` 缺失返回 false——逐条与源码一致,无任何编造。 - 约束极其贴合本库且经核验为真:import 示例 `"../db/client.ts"` 与 `login.ts:4`/`reportBuilder.ts:2` 逐字相符;"eslint 未安装、勿用 npm run lint"属实(`lint` 脚本存在但 eslint 不在依赖);"依赖尚未安装"属实(无 node_modules)。这种对"陷阱"的预警含金量很高。 - scope/acceptance 可执行可验证:明确"只新增一个测试文件、绝不改 src/package

### 007-dark-mode — 原始:「支持一下暗黑模式」
**优化后提示:**

```
为 Web 前端增加暗黑模式(dark mode)支持。当前 `src/web` 只有一套亮色主题,需要在不破坏现有亮色外观的前提下,增加一套暗色配色并提供切换机制。

## 目标
- 在现有 `src/web/theme/theme.ts` 的基础上,新增一套**暗色调色板**(dark palette),与亮色对齐相同的 token 结构。
- 提供运行时**切换亮/暗主题**的机制,并让现有页面/组件随之响应。
- 不引入新依赖,不改动 `src/server/**`,不破坏现有亮色渲染效果。

## 范围
**要改:**
- `src/web/theme/theme.ts` — 当前导出单一 `const theme`(`colors` / `radius` / `space`,`as const`,并 `export type Theme = typeof theme`)。在此扩展出 `light` / `dark` 两套 colors,保持 `radius`、`space` 共用,并保证 `Theme` 类型仍可用。
- `src/web/pages/Dashboard.tsx` — 第 2 行 `import { theme } from "../theme/theme.ts"`,在第 20/22 行用 `theme.colors.bg / text / textMuted`;改为读取**当前激活主题**而非静态单例。
- `src/web/components/OrdersTable.tsx` — 第 2 行同样静态导入 `theme`,在 17/19/20–23/28–32 行用 `theme.colors.text / border` 等;同样改为读取当前激活主题。
- 切换机制所需的新文件(如 `src/web/theme/ThemeContext.tsx` 或 `useTheme` hook、主题切换按钮),放在 `src/web/theme/` 或 `src/web/components/` 下,命名风格与现有文件一致。

**绝不改:**
- `src/server/**`(auth / orders / db / reports / index.ts)——本需求与后端无关。
- 现有亮色的具体色值与视觉效果(亮色下渲染结果应与改造前一致)。
- `theme` 现有的对外形态:`theme.ts` 被另外两个文件按名 `import { theme }`,若重命名/删除该导出务必同步更新这两个引用处,避免编译断裂。

## 约束(从代码库现状推断,务必遵守)
- **技术栈**:TypeScript(`strict: true`)+ React 18,模块为 `NodeNext`;现有相对导入**带 `.ts/.tsx` 扩展名
```
**⚠️ 待拍板:** ` 确认后再做。 - **不要引入新依赖**:`dependencies` 仅 `express / react / react-dom`。不要加 `styled-components` / `next-themes` 等。 - **最小改动**:不要顺手重构无关代码(表格逻辑、数据获取等)。  ## 建议步骤(先理解、再动手) 1. **先复述理解**:读完上述 3 个文件后,用一两句话说明"亮色现状如何被消费"以及你打算如何让两个组件改为消费动态主题,等我确认后再写代码。 2. 在 `theme.ts` 中把 `colors` 拆为 `light` 与 `dark` 两套(dark 给出合理默认:深底浅字,如 `bg:#0b0e14` / `surface:#161b22` / `text:#e6e6e6` / `textMuted:#9aa4b2` / `bo
**🧑‍⚖️ 裁判:** - 实地核验:`theme.ts` 的 `theme` 单例(`colors`/`radius`/`space`/`as const`/`export type Theme = typeof theme`)、`Dashboard.tsx`(第2行 `import { theme }`、第20行 `bg/text`、第22行 `textMuted`)、`OrdersTable.tsx`(第2行导入、17 `text`、19/28 `border`、20–23/29–32 `space(2)`)——行号与符号逐一吻合,**零编造**。context_files 给满分。 - 约束高度贴合实库且经查证:`strict:true` + `NodeNext` + 相对导入带 `.ts/.tsx` 扩展名(真)、内联 `style={{}}` 范式(全库无 `.css`/CSS 变量/styled-components/Tailwind,真)、依赖仅 `express/react/react-dom`(真)。scope 的"若重命名 `theme` 导出须同步两个 im

### 008-integrate-payment — 原始:「接入支付」
**优化后提示:**

```
为订单系统接入支付能力,把当前未实现的结算入口真正打通。本任务为**高风险**(碰钱 / 碰密钥 / 可能碰线上),务必先探查复述、再分步动手,关键决策先与用户确认。

## 背景(已在本库确认的事实)
- 结算入口已留好桩:`src/server/orders/checkout.ts`
  - `checkout(input: CheckoutInput): CheckoutResult` 当前直接 `throw new Error("payment not implemented")`。
  - 已有类型:`CheckoutInput { userId; items: {sku; qty; price}[] }`、`CheckoutResult { order: Order; paymentUrl?: string }`。
  - 文件内 TODO 明确写着:「接入支付(Stripe / 支付宝 / 微信支付?)—— 产品尚未拍板渠道」。
- 订单模型 `src/server/db/client.ts`:`Order.status` 取值为 `"pending" | "paid" | "shipped" | "cancelled"`,含 `total`、`createdAt`。
  - ⚠️ 现有内存版 `db.orders` **只有 `listByUser` / `findById`,没有 `insert`**;`db.orderItems` 只有 `listByOrder`。`checkout()` 要落订单,需先在 `client.ts` 补 `orders.insert` / `orderItems.insert`(以及生成 `id`、按 items 计算 `total`)。
  - 该 DB 是「极简内存版仅供 fixture」,可直接扩展,无需替换为真实数据库。
- 路由入口 `src/server/index.ts` 目前只挂了 `/api/login` 与 `ordersRouter`;**没有任何结算路由**,`checkout()` 当前未被任何代码调用(死桩)。
- 鉴权惯例:`src/server/auth/middleware.ts` 的 `requireAuth` 校验 `Authorization: Bearer <token>` 并写入 `req.userId`(类型 `AuthedRequest`)。新增需登录的接口请复用它,参考 `src/server/orders/orders.controller.ts` 的写法。

## 目标
把 `checkout()` 从抛错的桩,变成真实可用的下单+发起支付流程:创建订单(`status: "pending"`)、向所选支付渠道发起支付、返回可跳转的 `paymentUr
```
**⚠️ 待拍板:** `)。 3. 先扩 `db.orders.insert` / `db.orderItems.insert`,让「创建 pending 订单」可独立工作。 4. 实现 `checkout()`:建单 → 调渠道发起支付 → 返回 `paymentUrl`。 5. 新增 `POST /api/checkout` 路由并挂载;手动验证返回结构。 6. 实现 webhook:验签 + 幂等 + 将订单置 `"paid"`。 7. 在 README/`.env.example` 记录所需环境变量与本地联调方式。  ## 验收标准 - ⚠️ **类型检查为主**:`npm install` 后跑 `npm run build`(= `tsc -p tsconfig.json`,typescript 在 devDependencies 里,确凿可用)必须通过、无类型错误。 - ⚠
**🧑‍⚖️ 裁判:** - **零编造,定位精确到字符级。** 逐一核验了引用的所有文件/符号:`checkout()` 抛错字符串 `"payment not implemented"`、文件内 TODO 原文、`CheckoutInput`/`CheckoutResult` 字段、`Order.status` 枚举、`requireAuth`/`AuthedRequest`、`process.env.PORT` 全部与代码一致。`context_files` 当之无愧判 5。 - **关键负空间(缺失项)也判断对了。** 「`db.orders` 只有 `listByUser`/`findById`、没有 `insert`;`db.orderItems` 只有 `listByOrder`」属实——这正是实现 `checkout()` 落单前必须先补的隐藏前置工作,优化提示主动挖了出来,显著抬高了可执行性。 - **验收部分最见功力:三个"坑"全部核实为真。** lint 脚本 `eslint src` 确实跑不起来(eslint 不在依赖、无配置);仓库确无测试文件、`node

### 009-cleanup-old-data — 原始:「把数据库里没用的旧订单清理掉」
**优化后提示:**

```
为订单数据新增一个**可控、可预览、可回退**的"旧订单清理"能力。注意:本仓库的"数据库"是 `src/server/db/client.ts` 里的**内存数组**(`const orders: Order[] = []`),没有真正的 SQL / 持久化 / 迁移;且 `db.orders` 目前**只有 `listByUser` 和 `findById`,没有任何删除或"列出全部"的方法**——所以"清理"需要先补能力,不能直接删。

## 目标
提供一个清理函数,能按"状态 + 账龄(createdAt)"筛出候选旧订单并删除/归档它们,同时正确处理关联的 `orderItems`。**默认先做"预览(dry-run)",在与用户确认筛选语义前不真正删除任何数据。**

## 范围
**改这里:**
- `src/server/db/client.ts`:在 `db.orders` 上新增最小必要方法,例如 `listAll()`(便于按条件筛选)和删除/软删方法;若选软删,给 `Order` 加可选字段(如 `deletedAt?: number`)。在 `db.orderItems` 上新增 `deleteByOrder(orderId)`(或软删)以处理级联。
- 新增一个清理入口,放在 `src/server/orders/` 下(如 `orders.cleanup.ts`),导出:
  - `findStaleOrders(opts)` —— 纯查询,返回将被影响的订单(预览/dry-run,不改数据);
  - `cleanupStaleOrders(opts)` —— 实际执行,内部复用上面的筛选,返回被处理的条数与 id 列表。

**绝不改:**
- `src/server/auth/*`、`src/server/reports/*`、`src/web/*`、`src/server/orders/checkout.ts`。
- 不改 `listOrdersWithItems` / `getOrderItems` 的现有签名与行为(可新增,不改旧)。
- 不改 `Order.status` 联合类型的现有取值含义。

## 约束(贴合本库现状)
- ESM 项目(`"type":"module"`),相对导入**必须带 `.ts` 后缀**(参照现有 `from "../db/client.ts"`)。
- **不要引入新依赖**(当前仅 express/react;无 ORM、无日期库)。账龄用 `createdAt`(毫秒时间戳)与传入的"当前时间/截止时间"比较,**时间基准作为参数传入**,不要在库代码里直接取 `Date.now()`,以便测试可控。
- 延续现有 `db` 对象的封装风格(方法挂在 `db.orders`
```
**⚠️ 待拍板:** ` 里的关键语义**(什么算"没用"、"旧"的阈值、硬删还是软删、`orderItems` 怎么处理)后再继续。 3. 先实现 `findStaleOrders`(纯预览),让用户能看到"将删哪些"再实现 `cleanupStaleOrders`。 4. 删除逻辑**幂等、可回退**:优先软删(打标记)而非物理删除;若确定物理删,先保证预览与实删走同一套筛选条件。 5. 为清理函数补一个 **vitest 单测**:在测试里自行 seed 几条不同 status/createdAt 的订单,断言筛选与删除/级联结果正确(含"不该删的没被删"的负向用例)。  ## 验收标准 - `npm run build`(即 `tsc -p tsconfig.json`)通过,无类型错误。 - 新增 vitest 单测通过(`npm test`,即 `vitest run`);测
**🧑‍⚖️ 裁判:** - 实地核验 18 个引用(文件 + 符号)全部为真且定位精准:`client.ts` 内存数组、`db.orders` 仅 `listByUser/findById`、`db.orderItems` 仅 `listByOrder`、`Order.status` 联合取值、`createdAt:number`、`listOrdersWithItems/getOrderItems`——逐一对得上。`context_files` 判 5,无造假。 - 意图重构出色:把字面"删旧订单"升级为"可控/可预览/可回退",并准确指出"清理"前置依赖——当前根本没有删除/列全方法,需先补能力。这是对真正意图(安全清理而非莽撞删数据)的精准把握,before 仅停留在危险的字面祈使。 - 约束高度贴库且可执行:`.ts` 后缀(有现存 `from "../db/client.ts"` 佐证)、禁新依赖、时间基准作参数而非库内 `Date.now()`(便于测试)、级联处理 `orderItems` 防孤儿——均与仓库现状吻合。 - 验收里"`npm run lint` 跑不

### 010-upgrade-deps — 原始:「顺手把依赖都升级到最新版本」
**优化后提示:**

```
## 目标
把 `package.json` 里的依赖做一次**安全、可控**的升级,并保证升级后项目**仍能构建、测试通过**。注意:本仓库 `eval/fixtures/sample-app` 当前**没有 lockfile,也没有装 node_modules**,升级前需先建立可回退基线。

## 背景(已探查到的真实现状)
- 包名 `acme-orders` v1.2.0,ESM(`"type": "module"`),TS。
- **dependencies**:`express ^4.19.2`、`react ^18.3.1`、`react-dom ^18.3.1`
- **devDependencies**:`@types/express ^4.17.21`、`@types/react ^18.3.3`、`tsx ^4.16.0`、`typescript ^5.5.0`、`vitest ^2.0.0`
- **scripts**:`dev`=`tsx watch src/server/index.ts`、`build`=`tsc -p tsconfig.json`、`test`=`vitest run`、`lint`=`eslint src`
- ⚠️ **lint 脚本不可用**:`"lint": "eslint src"` 但 `eslint` **不在依赖里**,直接跑会失败。**不要把 `npm run lint` 当验收标准**(除非你显式补装 eslint,而这超出本次范围)。
- ⚠️ **存在跨大版本升级,属于破坏性变更**,需特别对待:
  - `express 4 → 5`:路由/中间件有破坏性改动,影响 `src/server/index.ts`、`src/server/orders/orders.controller.ts`、`src/server/auth/middleware.ts`。
  - `react / react-dom 18 → 19` + `@types/react 18 → 19`:影响 `src/web/components/OrdersTable.tsx`、`src/web/pages/Dashboard.tsx`。
  - `vitest 2 → 3`:测试运行器大版本,可能需调配置。
  - `typescript`、`tsx`、`@types/express`:通常在当前大版本内小幅升级,风险较低。

## 范围
**改:** 仅 `eval/fixtures/sample-app/package.json` 的版本号,以及随之生成/更新的 lockfile。
**不改(硬约束):**
- 不改任何 `src/**` 业务代码——**除非**某次升级导致 `build`/`test` 失败
```
**⚠️ 待拍板:** ` 与用户确认是否要做**,确认前不要升。 - `@types/*` 必须与其对应运行时库的大版本保持一致(如升 react 到 19,则 @types/react 也到 19;反之亦然)。  ## 步骤(先探查复述,再动手;可回退) 1. **建立基线**:先 `npm install` 让现状可装、记录当前 `npm run build` 与 `npm test` 是否本就通过(基线绿/红)。若本就有红,先报告,不要把已有问题算到升级头上。 2. **复述计划**:列出每个依赖「当前版本 → 目标版本」、归入安全档还是破坏档、预计影响的真实文件,交给用户看。 3. **执行安全档**:更新版本号 → `npm install` → `npm run build` → `npm test`,全绿后提交这一档。 4. **破坏档**:仅在用户确认后,**逐个**升级
**🧑‍⚖️ 裁判:** - 实地核验:引用的 8 个路径(package.json、src/server/index.ts、orders/orders.controller.ts、auth/middleware.ts、web/components/OrdersTable.tsx、web/pages/Dashboard.tsx、tsconfig.json、reports/reportBuilder.ts)全部真实存在,且符号用法吻合——express 确在三处用到 Router/Request/Response,Dashboard 确用 useState/useEffect,reportBuilder 头部确有"需要重构"注释。无任何编造,context_files 给满分。 - 难得的"已探查现状":准确指出无 lockfile、无 node_modules、eslint 未安装(经查 deps/devDeps 确实没有 eslint),并明确禁止把 `npm run lint` 当验收——这是真正避免假阴性失败的关键细节,constraints 与 acceptance 都很扎实
