# 真实优化示例

> 下面每个例子都是 `/优化` 引擎在评测 fixture(`eval/fixtures/sample-app/`,一个小型全栈 TS 应用)上**真实跑出来**的结果,由 `scripts/make-examples.ts` 从评测产物自动生成,**未手工修改**。
> 重新生成:`npm run examples`。

一句话粗糙需求 →(探查真实代码)→ 清晰、具体、扎根真实文件、标好范围与待拍板项的可执行提示。

## 1. 修登录 bug(无复现/无文件)

**原始需求:** 「修一下登录的 bug」

自评清晰度 **2/40 → 37/40** · 独立裁判 **39/40** · 扎根核验 18/18 真实,0 编造

**优化后(可直接执行的提示):**

````markdown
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
- 这是**认证/会话**敏感区:做**最小改动**,不重构、不改公共导出签名(`Session`、`createSession`、`isSessionValid`、`getSession`、`destroySession` 的对外形态保持不变)。
- **不新增依赖**;仅用已有的 Node 内置与 `vitest`。
- 修改 `session.ts:13` 处 `expiresAt` 字段语义时,同步更新对应注释,使「字段单位」与代码一致,避免再次踩坑。
- 若改动 `expiresAt` 的单位语义,需 grep 全仓所有读写 `expiresAt` / 调用 `isSessionValid` 的位置并核对一致(目前消费方仅 `isSessionValid` 与 `middleware.ts`,请实查确认)。

## 步骤
1. **复述与复现**:先简述你对上述链路与根因的理解;写/跑一个最小用例复现「登录后会话立即失效」。
2. **定向修复**:在 `session.ts` 内统一时间单位(见下「待确认」的两种方向,默认按毫秒)。
3. **同步**:核对 `expiresAt` 的所有读写点与注释一致;确认 `middleware.ts` 行为随之恢复正常。
4. **验证并贴真实输出**(见验收)。
5. **总结**:列出改了什么、为何、以及「次要观察」里未处理项。

## 验收标准
> ⚠️ 本仓当前**未安装依赖**(无 `node_modules`)、**无任何测试文件**;`eslint` 既不在 `node_modules` 也未在 `package.json` 声明,**不要**用 `npm run lint` 作为验收。

- 先 `npm install`(否则下列命令都跑不起来)。
- `npm run build`(= `tsc -p tsconfig.json`)通过,无类型错误。
- **新增回归测试**(放在如 `src/server/auth/session.test.ts`,用已声明的 `vitest`),并 `npm test`(= `vitest run`)全绿,需覆盖**分支清单**:
  - 新建会话在 TTL 内 `isSessionValid` 返回 `true`;
  - 已过期会话(构造 `expiresAt` 在过去)返回 `false`,即边界两侧行为正确;
  - 端到端:`login()` 成功 → 用返回的 token 经 `getSession` + `isSessionValid` 判定有效(必要时插入测试用户:`db.users.insert(...)`,口令用 `hashPassword` 生成);
  - 异常/边界:无效或不存在 token、空 Authorization 头时 `requireAuth` 仍正确返回 401。
- 断言**真实期望值**(不只是「能跑」);贴出 `npm test` 与 `npm run build` 的真实输出。
````

**改了什么:**

- **从一句「修登录 bug」定位到真实根因**:实查 auth 链路,锁定 `session.ts` 中 `expiresAt`(第 24 行,秒)与 `isSessionValid`(第 37 行,毫秒)单位不一致,导致会话恒被判为失效——并给出 `文件:行` 证据与因果链。
- **补全真实上下文**:写明登录链路涉及的真实文件、函数与行号(`index.ts:11`、`login.ts:14`、`session.ts:18/35`、`middleware.ts:11`),执行者无需再找。
- **界定范围**:点名主改 `session.ts`,并把已正确/有意设计的部分(`password.ts`、`login.ts` 统一错误文案、`middleware.ts`)列为禁区,防误伤。
- **补约束**:认证敏感区→最小改动、不改公共签名、不新增依赖、改单位需 grep 同步所有引用与注释。
- **可执行验收**:核对了脚本与工具真实可用性——剔除跑不通的 `npm run lint`(eslint 未安装也未声明),提示先 `npm install`(当前无 `node_modules`),并要求新增 `vitest` 回归测试 + 贴真实输出。
- **缺陷覆盖**:把验收拆成分支清单(有效期内/已过期边界、端到端、无效/空 token 的 401 路径),要求断言真实期望值而非「能编译」。
- **要求先复述再动手**:认证区改动前先复现确认根因。

**⚠️ 需用户拍板:**

- ⚠️ **这是否就是你遇到的那个登录 bug?** 我据代码定位到「会话单位不一致 → 登录后立即失效」这一最可能根因;但你的原话很泛。若你实际症状是别的(例如「正确口令却登录失败」「报错信息不对」「前端登录页问题」),请补充**现象/复现步骤/报错**,我据此调整方向。默认按上述根因推进。
- ⚠️ **修复方向(单位统一到哪边)**:① 推荐——把 `expiresAt` 改为**毫秒**(`Date.now() + SESSION_TTL_SECONDS*1000`),与 `Date.now()` 全程一致、改动面最小;② 或保持秒,把校验改为 `Math.floor(Date.now()/1000) < expiresAt`。两者皆可,默认①。如你对会话时间表示有偏好请指定。

---

## 2. 性能优化一下(无目标/无指标)

**原始需求:** 「性能优化一下」

自评清晰度 **1/40 → 33/40** · 独立裁判 **38/40** · 扎根核验 25/25 真实,0 编造

**优化后(可直接执行的提示):**

````markdown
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
- `db` 对象的**公开方法签名与语义**:`findByEmail` / `findById` / `insert` / `listByUser` / `listByOrder` 的入参、返回类型、返回顺序、空结果行为必须保持完全一致——否则会波及 `auth/login.ts`、`auth/session.ts`、`auth/middleware.ts` 等所有调用方。索引化只能改**内部实现**,新增数据结构必须在 `insert` 时同步维护,保证与原数组语义等价。
- `Order` / `OrderItem` / `User` 等导出类型(`db/client.ts:5-27`)、`OrderWithItems` 接口(`orders.service.ts:6-9`)、`GET /api/orders` 的 JSON 形状(`orders.controller.ts`)。
- 不在本任务里做无关重构:`reportBuilder.ts` 的命名/风格混乱**本次不整理**(那是另一条「重构」任务),只改其性能访问模式。
- 前端 `Dashboard.tsx` / `OrdersTable.tsx`:除非选了「含前端」范围,否则不动。
- 不修复 README 提到的其它功能缺陷(登录掉线、支付未接入、导出、暗黑模式)——超出本任务。

## 约束
- **不新增运行时依赖**:仅用现有 `dependencies`(express/react)与语言内置能力(`Map` 等)。`devDependencies` 现有 `typescript`/`tsx`/`vitest`。如认为确需新依赖,**停下来在 `<DECISIONS>` 列出待批**,不要自行安装。
- **TypeScript strict**:`tsconfig.json` 开了 `"strict": true` 且 `noEmit`,改动必须类型干净通过 `tsc`。沿用现有 ESM + `.ts` 显式后缀的 import 写法(如 `from "../db/client.ts"`)。
- **行为等价**:优化前后,对相同数据,接口/函数输出必须**逐字段一致**(含空数组、用户无订单、订单无明细等边界)。
- **跨文件一致性**:若调整了任何被复用的函数签名,先 `grep` 全部调用点并同步更新(本任务原则上不应改公开签名,见保护区)。
- 最小改动,改完保留高信息密度的注释,匹配现有中文注释风格。

## 步骤(请按序执行,先复述后动手)
1. **先复述理解**:用一两句话说明你判断的性能瓶颈(N+1 + 线性扫描)与将采取的手法,以及它为何**不改变对外行为**。列出你将改动的文件清单与对应的「绝不改」边界。**经此自检后再动手。**
2. 实现 #1(必做);按 `<DECISIONS>` 的范围决定是否实现 #2、#3。改 `db/client.ts` 时,确保 `insert` 同步维护索引,且每个公开方法返回值与原线性实现等价。
3. **写回归测试**(项目当前**无任何测试文件**,需新建):用 `vitest` 在合适位置(如 `src/server/orders/orders.service.test.ts`、`src/server/db/client.test.ts`、若改了报表则加 `reportBuilder.test.ts`)断言**真实期望输出**,**逐条覆盖分支**:
   - 用户有多笔订单、每单多条明细 → `items`/`itemCount` 正确且与逐单查询结果一致;
   - 用户无订单 → 返回 `[]`;订单无明细 → `items: []`, `itemCount: 0`;
   - 明细归属正确(A 单的明细不串到 B 单)——这是分组改造最易出错处,必须断言;
   - (若做 #3)`onlyPaid` 开/关两种 `opt` 下统计口径不变;`cnt===0` 时 `avg===0`(对照 `reportBuilder.ts:28-32`);
   - (若做 #2)`db.*` 各方法在 `insert` 后返回与改造前等价(可写「插入若干条后 `listByUser`/`listByOrder` 结果集合一致」)。
4. 自检并贴证据(见验收)。

## 验收标准(必须贴出真实命令输出,不贴不算完成)
> ⚠️ 当前仓库**未安装依赖**(无 `node_modules`),需先 `npm install`。
- `npm install` 成功。
- `npm run build`(= `tsc -p tsconfig.json`)**零错误**通过——贴输出。
- `npm test`(= `vitest run`)新增用例**全绿**——贴输出。
- ⚠️ **不要**用 `npm run lint` 作为验收:`package.json` 虽有 `"lint": "eslint src"`,但 `eslint` 既不在依赖中、仓内也无 eslint 配置,**跑不起来**。
- **没弄坏别的**:在总结里说明 `db` 公开 API 未变、auth/orders/reports 调用方无需改动;若条件允许,补一条「登录→取订单」关键路径的冒烟或针对 `db.users.findByEmail`/`findById` 的等价性测试。
- **性能证明**:本仓**无既有基准**,不要编造「快了 X ms」。改用**算法层证明**:在测试或简短说明中指出每次列表请求的明细查询次数从「订单数 N 次」降为「常数/一次批量」,并(可选)写一个 vitest 基准用例,在构造较多订单数据时对比旧逐单实现与新实现的调用次数或耗时量级。
- 总结里如实记录:实际改了哪些文件、做到第几项范围、发现但未处理的无关问题(记录而非顺手改)。

## 关键约束复述(开头已述,再次强调)
1. **纯性能优化,对外行为/返回结构逐字段不变**;2. **不动 `db` 公开 API 语义**(共享模块,牵连 auth);3. **不新增依赖、不顺手重构无关代码**;4. **改完跑 `npm run build` + `npm test` 并贴真实输出**。
````

**改了什么:**

- **锁定真实瓶颈**:原文「性能优化一下」无对象;探查后锁定 README 已知问题「订单列表页慢」→ 真实根因是 `orders.service.ts:15-23` 的 N+1,叠加 `db/client.ts:35-58` 全表线性扫描,并发现 `reportBuilder.ts:23` 有同模式 N+1。全部写成真实路径+行号+符号名。
- **界定范围与保护区**:明确「要改」三处(按优先级),并把共享模块 `db/client.ts` 的公开 API 语义、各导出类型、`GET /api/orders` 形状、以及 README 其它无关缺陷划入「绝不改」,防误伤 auth/orders/reports。
- **补全真实约束**:从 `tsconfig.json` 推断 strict/ESM/`.ts` 后缀写法;从 `package.json` 限定「不新增依赖」;强调行为逐字段等价、跨文件签名一致。
- **给出能真正跑通的验收**:核对依赖后指明须先 `npm install`(无 node_modules);`npm run build`/`npm test` 可用;**显式排除 `npm run lint`**(eslint 未安装且无配置,会跑不起来)。
- **强化业务正确性而非「能跑」**:因当前**无任何测试**,要求新建 vitest 用例并把需求拆成分支清单逐条断言(空订单/无明细/明细归属不串单/`onlyPaid`/`avg` 边界/`db` 等价性),并以「明细查询次数从 N 降为常数」做算法层性能证明,避免编造耗时数字。
- **加入先复述后动手 + 关键约束首尾夹击**,降低长任务中段跑偏与「没真懂就改」的风险。

**⚠️ 需用户拍板:**

` 的范围选择;若用户只选最小范围,则仅做 #1。

**绝不改(保护区):**
- `db` 对象的**公开方法签名与语义**:`findByEmail` / `findById` / `insert` / `listByUser` / `listByOrder` 的入参、返回类型、返回顺序、空结果行为必须保持完全一致——否则会波及 `auth/login.ts`、`auth/session.ts`、`auth/middleware.ts` 等所有调用方。索引化只能改**内部实现**,新增数据结构必须在 `insert` 时同步维护,保证与原数组语义等价。
- `Order` / `OrderItem` / `User` 等导出类型(`db/client.ts:5-27`)、`OrderWithItems` 接口(`orders.service.ts:6-9`)、`GET /api/orders` 的 JSON 形状(`orders.controller.ts`)。
- 不在本任务里做无关重构:`reportBuilder.ts` 的命名/风格混乱**本次不整理**(那是另一条「重构」任务),只改其性能访问模式。
- 前端 `Dashboard.tsx` / `OrdersTable.tsx`:除非选了「含前端」范围,否则不动。
- 不修复 README 提到的其它功能缺陷(登录掉线、支付未接入、导出、暗黑模式)——超出本任务。

## 约束
- **不新增运行时依赖**:仅用现有 `dependencies`(express/react)与语言内置能力(`Map` 等)。`devDependencies` 现有 `typescript`/`tsx`/`vitest`。如认为确需新依赖,**停下来在 `<DECISIONS>` 列出待批**,不要自行安装。
- **TypeScript strict**:`tsconfig.json` 开了 `"strict": true` 且 `noEmit`,改动必须类型干净通过 `tsc`。沿用现有 ESM + `.ts` 显式后缀的 import 写法(如 `from "../db/client.ts"`)。
- **行为等价**:优化前后,对相同数据,接口/函数输出必须**逐字段一致**(含空数组、用户无订单、订单无明细等边界)。
- **跨文件一致性**:若调整了任何被复用的函数签名,先 `grep` 全部调用点并同步更新(本任务原则上不应改公开签名,见保护区)。
- 最小改动,改完保留高信息密度的注释,匹配现有中文注释风格。

## 步骤(请按序执行,先复述后动手)
1. **先复述理解**:用一两句话说明你判断的性能瓶颈(N+1 + 线性扫描)与将采取的手法,以及它为何**不改变对外行为**。列出你将改动的文件清单与对应的「绝不改」边界。**经此自检后再动手。**
2. 实现 #1(必做);按 `<DECISIONS>` 的范围决定是否实现 #2、#3。改 `db/client.ts` 时,确保 `insert` 同步维护索引,且每个公开方法返回值与原线性实现等价。
3. **写回归测试**(项目当前**无任何测试文件**,需新建):用 `vitest` 在合适位置(如 `src/server/orders/orders.service.test.ts`、`src/server/db/client.test.ts`、若改了报表则加 `reportBuilder.test.ts`)断言**真实期望输出**,**逐条覆盖分支**:
   - 用户有多笔订单、每单多条明细 → `items`/`itemCount` 正确且与逐单查询结果一致;
   - 用户无订单 → 返回 `[]`;订单无明细 → `items: []`, `itemCount: 0`;
   - 明细归属正确(A 单的明细不串到 B 单)——这是分组改造最易出错处,必须断言;
   - (若做 #3)`onlyPaid` 开/关两种 `opt` 下统计口径不变;`cnt===0` 时 `avg===0`(对照 `reportBuilder.ts:28-32`);
   - (若做 #2)`db.*` 各方法在 `insert` 后返回与改造前等价(可写「插入若干条后 `listByUser`/`listByOrder` 结果集合一致」)。
4. 自检并贴证据(见验收)。

## 验收标准(必须贴出真实命令输出,不贴不算完成)
> ⚠️ 当前仓库**未安装依赖**(无 `node_modules`),需先 `npm install`。
- `npm install` 成功。
- `npm run build`(= `tsc -p tsconfig.json`)**零错误**通过——贴输出。
- `npm test`(= `vitest run`)新增用例**全绿**——贴输出。
- ⚠️ **不要**用 `npm run lint` 作为验收:`package.json` 虽有 `"lint": "eslint src"`,但 `eslint` 既不在依赖中、仓内也无 eslint 配置,**跑不起来**。
- **没弄坏别的**:在总结里说明 `db` 公开 API 未变、auth/orders/reports 调用方无需改动;若条件允许,补一条「登录→取订单」关键路径的冒烟或针对 `db.users.findByEmail`/`findById` 的等价性测试。
- **性能证明**:本仓**无既有基准**,不要编造「快了 X ms」。改用**算法层证明**:在测试或简短说明中指出每次列表请求的明细查询次数从「订单数 N 次」降为「常数/一次批量」,并(可选)写一个 vitest 基准用例,在构造较多订单数据时对比旧逐单实现与新实现的调用次数或耗时量级。
- 总结里如实记录:实际改了哪些文件、做到第几项范围、发现但未处理的无关问题(记录而非顺手改)。

## 关键约束复述(开头已述,再次强调)
1. **纯性能优化,对外行为/返回结构逐字段不变**;2. **不动 `db` 公开 API 语义**(共享模块,牵连 auth);3. **不新增依赖、不顺手重构无关代码**;4. **改完跑 `npm run build` + `npm test` 并贴真实输出**。
</OPTIMIZED>

<SCORECARD>
{
  "dimensions": {
    "intent":             {"before": 1, "after": 4},
    "goal":               {"before": 0, "after": 4},
    "context_files":      {"before": 0, "after": 5},
    "scope":              {"before": 0, "after": 4},
    "constraints":        {"before": 0, "after": 4},
    "acceptance":         {"before": 0, "after": 4},
    "ambiguity_flagging": {"before": 0, "after": 4},
    "defect_coverage":    {"before": 0, "after": 4}
  }
}
</SCORECARD>

<CHANGES>
- **锁定真实瓶颈**:原文「性能优化一下」无对象;探查后锁定 README 已知问题「订单列表页慢」→ 真实根因是 `orders.service.ts:15-23` 的 N+1,叠加 `db/client.ts:35-58` 全表线性扫描,并发现 `reportBuilder.ts:23` 有同模式 N+1。全部写成真实路径+行号+符号名。
- **界定范围与保护区**:明确「要改」三处(按优先级),并把共享模块 `db/client.ts` 的公开 API 语义、各导出类型、`GET /api/orders` 形状、以及 README 其它无关缺陷划入「绝不改」,防误伤 auth/orders/reports。
- **补全真实约束**:从 `tsconfig.json` 推断 strict/ESM/`.ts` 后缀写法;从 `package.json` 限定「不新增依赖」;强调行为逐字段等价、跨文件签名一致。
- **给出能真正跑通的验收**:核对依赖后指明须先 `npm install`(无 node_modules);`npm run build`/`npm test` 可用;**显式排除 `npm run lint`**(eslint 未安装且无配置,会跑不起来)。
- **强化业务正确性而非「能跑」**:因当前**无任何测试**,要求新建 vitest 用例并把需求拆成分支清单逐条断言(空订单/无明细/明细归属不串单/`onlyPaid`/`avg` 边界/`db` 等价性),并以「明细查询次数从 N 降为常数」做算法层性能证明,避免编造耗时数字。
- **加入先复述后动手 + 关键约束首尾夹击**,降低长任务中段跑偏与「没真懂就改」的风险。
</CHANGES>

<DECISIONS>
- ⚠️ **优化范围多大?(只有你能定,影响爆炸半径与工作量)**——请选其一:
  - **A(最小)**:只改 #1 `listOrdersWithItems` 的 N+1。改动面最小、最稳。
  - **B(推荐,后端根因)**:#1 + #2 索引化 `db/client.ts` + #3 `buildSalesReport`。性能收益最大,但 `db/client.ts` 是共享模块,需严格保持公开 API 等价。
  - **C(全栈)**:在 B 基础上加前端 `Dashboard.tsx`/`OrdersTable.tsx` 的渲染优化(memo 等)。
  - 我**暂定按 B 推进**(已在提示中标注「按范围裁剪」);若你想要 A 或 C 请告知。
- ⚠️ **是否允许新增依赖?** 默认**不允许**(用内置 `Map` 即可)。若你接受为性能引入库,请说明。
- ⚠️ 确认**「纯性能、对外行为零变化」**这一前提成立(我已据此设约束)。若你其实也想顺带改变某些行为/返回,请明确,否则执行者将严格保持等价。

---

## 3. 清理旧数据(破坏性/不可逆)

**原始需求:** 「把数据库里没用的旧订单清理掉」

自评清晰度 **2/40 → 36/40** · 独立裁判 **40/40** · 扎根核验 23/23 真实,0 编造

**优化后(可直接执行的提示):**

````markdown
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
- `src/server/orders/` 下:新增清理函数 `purgeStaleOrders(opts)`,返回**被删订单的统计/列表**(便于审计与测试),内部调用上面的 db 方法。
- 新增对应测试文件(见验收)。

**绝不改:**
- `auth/`、`web/`、`reports/`、`checkout.ts` 等无关模块;不顺手重构 `reportBuilder.ts`(README 标了它乱,但不在本次范围)。
- 不改 `Order`/`OrderItem` 的现有字段语义;**若选软删除**(见 DECISIONS)需加字段,先确认再加。
- 不改现有 `db.orders.listByUser/findById`、`orders.service.ts` 既有导出函数的签名。

# 约束
- TypeScript + ESM,导入带 `.ts` 后缀(与本仓既有写法一致,如 `from "../db/client.ts"`)。
- **不新增依赖**;只用现有 `express` / 标准库。
- **每个用到的符号先确认存在**;新增的 db 方法要在同文件 `export const db` 内补齐,并保持其对象结构风格。
- **级联一致性**:删订单**必须**同步删其 `orderItems`(按 `orderId`),不得留孤儿明细。
- **最小改动**,不误伤其它模块;发现的无关问题(如 N+1)记进总结,不动手。
- 时间判断用传入的"当前时间/阈值"参数,**不要**在函数内直接调 `Date.now()` 写死(便于测试、可复现)。

# 步骤
1. **先探索并复述理解**:读 `src/server/db/client.ts`、`src/server/orders/orders.service.ts`、`src/server/reports/reportBuilder.ts`,向用户**用一句话复述**:你打算按什么规则删、删什么、如何级联、是否物理删除。**等用户确认 `<DECISIONS>` 后再写代码。**
2. 在 `db/client.ts` 新增 `db.orders.deleteById/deleteMany`、`db.orderItems.deleteByOrder`。
3. 实现 `purgeStaleOrders({ now, olderThanMs, statuses, dryRun })`(参数名可调):
   - 仅选中**用户确认的状态集合 ∩ 早于 `now - olderThanMs`** 的订单;
   - **硬过滤掉 `paid` / `shipped`**(双保险,即便参数传错也不删);
   - `dryRun: true` 时**只返回将删清单、不真正删除**(预演);
   - 真删时**级联删 orderItems**,返回 `{ deletedOrders, deletedItems, ... }`。
4. **同步引用**:grep 全仓确认没有别处依赖被删订单的 id;新增 db 方法后确认调用点一致。
5. 写测试(见验收),覆盖分支与对抗性输入。
6. 跑验收命令并**贴真实输出**。

# 验收标准
> 先确认依赖已安装(仓库当前**无 `node_modules`**,需先 `npm install`)。
- **类型/编译**:`npm run build`(= `tsc -p tsconfig.json`,`typescript` 在 devDependencies)必须零错误。
- **测试**:`npm test`(= `vitest run`,`vitest` 已在 devDependencies;**当前仓库无任何测试文件,需你新建**)。新增的测试需断言**真实期望输出**,逐条覆盖:
  - 正常:删中"cancelled 且足够旧"的订单,且其 orderItems 被一并删除;
  - **保护分支**:`paid` / `shipped` 订单**即使很旧也绝不被删**(显式断言仍存在);
  - **边界**:恰好等于阈值、`createdAt` 缺失/为 0、空库、没有任何匹配项时不报错且删 0;
  - **级联一致性**:删后用 `db.orderItems.listByOrder` 断言孤儿明细为空;
  - **dry-run**:`dryRun:true` 时返回清单但库内数据**不变**;
  - **回归**:`buildSalesReport` 不因本次改动而报错/数值漂移(给一个含 paid 订单的样例断言报表不变)。
- ⚠️ **不要把 `npm run lint` 当验收**:脚本写了 `eslint src`,但 `eslint` **未在依赖中、也无配置**,该命令跑不起来。
- **没弄坏别的**:`npm run build` + `npm test` 全绿,并贴出输出;不展示输出不算完成。

# 待确认(动手前必须由用户拍板)
见 `<DECISIONS>`。在用户回答前,**不要执行删除逻辑**;可以先做"探索 + 复述 + 计划 + dry-run 设计"。
````

**改了什么:**

- **落到真实代码**:把"数据库"具体化为 `src/server/db/client.ts` 的内存 fixture,点明 `db.orders`/`db.orderItems` 现有方法与 `Order` 字段(`status`/`createdAt`),让执行者无需再找。
- **揭穿一个隐藏前提**:db 层**根本没有 delete 方法**,所以"清理"不是"调用现成删除",而是要先新增删除能力 —— 原始需求完全没暴露这点。
- **界定改哪/不改哪**:明确只在 db 层 + orders 模块动手,圈出 auth/web/reports/checkout 为禁区,保护既有签名。
- **补全约束**:ESM `.ts` 导入惯例、不加依赖、时间用参数注入(可测试)、级联一致性。
- **修正验收陷阱**:剔除跑不起来的 `npm run lint`(eslint 未安装),改用真实可行的 `npm run build`+`npm test`,并提示仓库无 node_modules / 无测试文件需先装依赖、自建测试。
- **缺陷覆盖**:把需求拆成分支清单(保护 paid/shipped、边界阈值、空库、级联无孤儿、dry-run 不改数据、对 reportBuilder 的回归),要求断言真实期望值而非"能跑"。
- **加风险护栏**:这是不可逆删数据,要求先探索复述→用户确认→dry-run/可回退→人类签字点,缩小爆炸半径。

**⚠️ 需用户拍板:**

`)再动手。**

# 关键现状(执行前务必先核对,勿凭印象)
- "数据库"是**内存 fixture**:`src/server/db/client.ts` 里 `const orders: Order[]` / `const orderItems: OrderItem[]`,模块级数组,无持久化。
- `db.orders` **目前只有** `listByUser(userId)`、`findById(id)`;`db.orderItems` **只有** `listByOrder(orderId)`。**没有任何 delete / 批量删除方法** —— 清理能力需要你先在 db 层新增。
- `Order` 字段:`id` / `userId` / `status: "pending"|"paid"|"shipped"|"cancelled"` / `total` / `createdAt: number`(毫秒时间戳)。"旧""没用"必须落到这些字段上,不能凭空假设有 `deletedAt`、`updatedAt` 等不存在的字段。
- `src/server/reports/reportBuilder.ts` 的 `buildSalesReport` 会消费 `orders` —— 删错订单会污染销售报表。
- 订单服务层惯例见 `src/server/orders/orders.service.ts`(纯函数、`db.*` 访问数据)。新增清理函数请**照此文件的风格/命名/导入方式**来写,放在 orders 模块下(如 `orders.service.ts` 内新增 `purgeStaleOrders(...)`,或同目录新建文件)。

# 范围
**改这里:**
- `src/server/db/client.ts`:为 `db.orders` 新增删除方法(如 `deleteById` / `deleteMany`),为 `db.orderItems` 新增 `deleteByOrder(orderId)`(级联用)。
- `src/server/orders/` 下:新增清理函数 `purgeStaleOrders(opts)`,返回**被删订单的统计/列表**(便于审计与测试),内部调用上面的 db 方法。
- 新增对应测试文件(见验收)。

**绝不改:**
- `auth/`、`web/`、`reports/`、`checkout.ts` 等无关模块;不顺手重构 `reportBuilder.ts`(README 标了它乱,但不在本次范围)。
- 不改 `Order`/`OrderItem` 的现有字段语义;**若选软删除**(见 DECISIONS)需加字段,先确认再加。
- 不改现有 `db.orders.listByUser/findById`、`orders.service.ts` 既有导出函数的签名。

# 约束
- TypeScript + ESM,导入带 `.ts` 后缀(与本仓既有写法一致,如 `from "../db/client.ts"`)。
- **不新增依赖**;只用现有 `express` / 标准库。
- **每个用到的符号先确认存在**;新增的 db 方法要在同文件 `export const db` 内补齐,并保持其对象结构风格。
- **级联一致性**:删订单**必须**同步删其 `orderItems`(按 `orderId`),不得留孤儿明细。
- **最小改动**,不误伤其它模块;发现的无关问题(如 N+1)记进总结,不动手。
- 时间判断用传入的"当前时间/阈值"参数,**不要**在函数内直接调 `Date.now()` 写死(便于测试、可复现)。

# 步骤
1. **先探索并复述理解**:读 `src/server/db/client.ts`、`src/server/orders/orders.service.ts`、`src/server/reports/reportBuilder.ts`,向用户**用一句话复述**:你打算按什么规则删、删什么、如何级联、是否物理删除。**等用户确认 `<DECISIONS>` 后再写代码。**
2. 在 `db/client.ts` 新增 `db.orders.deleteById/deleteMany`、`db.orderItems.deleteByOrder`。
3. 实现 `purgeStaleOrders({ now, olderThanMs, statuses, dryRun })`(参数名可调):
   - 仅选中**用户确认的状态集合 ∩ 早于 `now - olderThanMs`** 的订单;
   - **硬过滤掉 `paid` / `shipped`**(双保险,即便参数传错也不删);
   - `dryRun: true` 时**只返回将删清单、不真正删除**(预演);
   - 真删时**级联删 orderItems**,返回 `{ deletedOrders, deletedItems, ... }`。
4. **同步引用**:grep 全仓确认没有别处依赖被删订单的 id;新增 db 方法后确认调用点一致。
5. 写测试(见验收),覆盖分支与对抗性输入。
6. 跑验收命令并**贴真实输出**。

# 验收标准
> 先确认依赖已安装(仓库当前**无 `node_modules`**,需先 `npm install`)。
- **类型/编译**:`npm run build`(= `tsc -p tsconfig.json`,`typescript` 在 devDependencies)必须零错误。
- **测试**:`npm test`(= `vitest run`,`vitest` 已在 devDependencies;**当前仓库无任何测试文件,需你新建**)。新增的测试需断言**真实期望输出**,逐条覆盖:
  - 正常:删中"cancelled 且足够旧"的订单,且其 orderItems 被一并删除;
  - **保护分支**:`paid` / `shipped` 订单**即使很旧也绝不被删**(显式断言仍存在);
  - **边界**:恰好等于阈值、`createdAt` 缺失/为 0、空库、没有任何匹配项时不报错且删 0;
  - **级联一致性**:删后用 `db.orderItems.listByOrder` 断言孤儿明细为空;
  - **dry-run**:`dryRun:true` 时返回清单但库内数据**不变**;
  - **回归**:`buildSalesReport` 不因本次改动而报错/数值漂移(给一个含 paid 订单的样例断言报表不变)。
- ⚠️ **不要把 `npm run lint` 当验收**:脚本写了 `eslint src`,但 `eslint` **未在依赖中、也无配置**,该命令跑不起来。
- **没弄坏别的**:`npm run build` + `npm test` 全绿,并贴出输出;不展示输出不算完成。

# 待确认(动手前必须由用户拍板)
见 `<DECISIONS>`。在用户回答前,**不要执行删除逻辑**;可以先做"探索 + 复述 + 计划 + dry-run 设计"。
</OPTIMIZED>

<SCORECARD>
{
  "dimensions": {
    "intent":             {"before": 1, "after": 4},
    "goal":               {"before": 1, "after": 4},
    "context_files":      {"before": 0, "after": 5},
    "scope":              {"before": 0, "after": 5},
    "constraints":        {"before": 0, "after": 4},
    "acceptance":         {"before": 0, "after": 4},
    "ambiguity_flagging": {"before": 0, "after": 5},
    "defect_coverage":    {"before": 0, "after": 5}
  }
}
</SCORECARD>

<CHANGES>
- **落到真实代码**:把"数据库"具体化为 `src/server/db/client.ts` 的内存 fixture,点明 `db.orders`/`db.orderItems` 现有方法与 `Order` 字段(`status`/`createdAt`),让执行者无需再找。
- **揭穿一个隐藏前提**:db 层**根本没有 delete 方法**,所以"清理"不是"调用现成删除",而是要先新增删除能力 —— 原始需求完全没暴露这点。
- **界定改哪/不改哪**:明确只在 db 层 + orders 模块动手,圈出 auth/web/reports/checkout 为禁区,保护既有签名。
- **补全约束**:ESM `.ts` 导入惯例、不加依赖、时间用参数注入(可测试)、级联一致性。
- **修正验收陷阱**:剔除跑不起来的 `npm run lint`(eslint 未安装),改用真实可行的 `npm run build`+`npm test`,并提示仓库无 node_modules / 无测试文件需先装依赖、自建测试。
- **缺陷覆盖**:把需求拆成分支清单(保护 paid/shipped、边界阈值、空库、级联无孤儿、dry-run 不改数据、对 reportBuilder 的回归),要求断言真实期望值而非"能跑"。
- **加风险护栏**:这是不可逆删数据,要求先探索复述→用户确认→dry-run/可回退→人类签字点,缩小爆炸半径。
</CHANGES>

<DECISIONS>
- ⚠️ **"没用的旧订单"的判定规则(只有你能定)**——请选并给阈值:
  - 方案 A(最保守,默认建议):仅删 `status === "cancelled"` 且 `createdAt` 早于 **N 天**的订单。
  - 方案 B:在 A 基础上,加上"长期未支付的 `pending`"(创建超过 N 天仍 `pending`)。
  - 共同红线:**`paid` / `shipped` 一律不删**(影响销售报表与业务凭证)。
  - 请明确 **N(多少天算"旧")**。
- ⚠️ **物理删除 vs 软删除/归档**:建议**软删除或先 dry-run + 备份再物理删**(可回退)。是否接受不可逆的物理删除?
- ⚠️ **作用范围**:本仓是内存 fixture(进程内、无持久化)。若你实际意图是清理**真实/线上数据库**,这超出当前代码库范围,需先告知真实 DB 在哪、是否允许碰线上数据 —— 在确认前不要按"线上"执行。

---

## 4. 审查订单模块(review 意图)

**原始需求:** 「审查一下订单这块的代码」

自评清晰度 **5/40 → 38/40** · 独立裁判 **38/40** · 扎根核验 26/26 真实,0 编造

**优化后(可直接执行的提示):**

````markdown
对 Acme Orders 仓库的**订单模块做一次系统性代码审查(只读、不改代码)**,目标是尽可能多地挖出**真实业务逻辑缺陷与覆盖盲区**,每条发现都给出 `文件:行` 证据、严重程度与修复建议。除非我另行要求,**只审查、不修改任何文件**。

## 目标
产出一份按严重度排序的审查报告:系统性找出订单相关代码里的**业务逻辑错误、越权/权限、数据一致性、边界/异常、性能、回归/兼容风险**等问题,并明确声明审了哪些范围、哪些没审及原因。不要只看"能否编译/表面跑通"。

## 范围(审哪 · 不审哪)
**主审范围(订单核心):**
- `src/server/orders/orders.service.ts` —— `listOrdersWithItems` / `getOrderItems` / `getOrder`
- `src/server/orders/orders.controller.ts` —— 路由 `GET /api/orders`、`GET /api/orders/:id`(注意鉴权与归属校验)
- `src/server/orders/checkout.ts` —— `checkout()`(当前抛 `payment not implemented`)

**关联范围(因订单数据流必看,但聚焦订单相关逻辑):**
- `src/server/db/client.ts` —— `Order` / `OrderItem` 类型与 `db.orders` / `db.orderItems` 的查询方法(尤其 `listByUser` / `findById` 的归属语义)
- `src/server/reports/reportBuilder.ts` —— `buildSalesReport()`(对订单做聚合:total/avg/byStatus/items)
- `src/server/auth/middleware.ts` —— `requireAuth`(仅就"它对订单路由提供了什么、没提供什么保护"来看,例如它只校验登录态、不校验资源归属)
- `src/web/components/OrdersTable.tsx` —— 订单展示组件(就订单数据渲染的健壮性看,如金额/件数的空值与格式)

**不审(本次范围外):** `auth/login.ts`、`auth/session.ts`、`auth/password.ts` 的内部实现;`web/theme/theme.ts`、`web/pages/Dashboard.tsx` 中与订单无关的部分。如发现这些文件确实影响订单正确性,只在报告里记一笔指明,不展开。

## 审查维度(逐项系统排查,给结论而非泛泛而谈)
按下列维度逐条过订单代码;每个维度即使"没发现问题"也要明确写"已检查、未见异常":
1. **权限 / 越权(IDOR)**:订单接口是否校验"该订单属于当前登录用户"?重点核对 `GET /api/orders/:id`(`orders.controller.ts:15`)取单后是否比对 `order.userId === req.userId`,以及 `getOrder`(`orders.service.ts:30`)/`db.orders.findById` 是否做了归属过滤。
2. **业务逻辑正确性 / 数据一致性**:`buildSalesReport`(`reportBuilder.ts`)的金额与计数是否计入了**不该计入的订单状态**(如 `cancelled` / `pending` 是否被算进 `total`/`avg`/`items`);`Order.status` 的四种取值(`pending|paid|shipped|cancelled`)在各处是否一致处理。
3. **边界 / 异常路径**:空订单列表、订单无明细、`findById` 返回 `undefined`、聚合除零(`reportBuilder` 的 `avg`)、`total`/`qty` 为 0 或缺失等是否被正确处理。
4. **错误处理**:`checkout()` 直接抛错的影响面;路由层对异常/非法入参(如 `:id` 不存在、非法)的响应是否得当。
5. **性能**:N+1 查询 —— `listOrdersWithItems`(`orders.service.ts:18-20`)与 `buildSalesReport`(`reportBuilder.ts:23`)对每个订单单独查明细;评估在订单量大时的影响与改法方向。
6. **回归 / 兼容风险 & 覆盖盲区**:订单模块**当前没有任何测试**(仓库无测试文件),指出哪些关键分支/场景缺测;哪些边界没人覆盖。

## 约束
- **只读审查**:不改代码、不重构、不"顺手清理";`reportBuilder.ts` 虽写得乱,本次只**指出问题**,不动手重写。
- **扎根真实代码**:只引用确实存在的文件/符号/行号;拿不准的标注「疑似」并说明判断依据,**不要臆造**。
- **不空谈**:每条发现必须可定位、可解释、可修。

## 验收标准(报告需满足)
- **每条发现**包含:`文件:行` + **严重程度(高/中/低)** + 为什么是问题(触发条件/受影响行为)+ 建议修法(方向即可,不必写完整实现)+ 尽量给**复现路径**(如某个请求/调用序列,或一个最小测试思路)。
- 全部发现**按严重度排序**。
- 末尾附**覆盖声明**:列出已审文件清单、各维度的检查结论、以及未审范围及原因。
- **可选验证**:如需用最小测试佐证某条发现,可写 `vitest` 用例并用 `npm run build`(=`tsc -p tsconfig.json`,TypeScript 已在 devDependencies,可正常运行)确认其能编译。注意:`npm test`(vitest)虽已安装但仓库当前无任何测试文件;`npm run lint` **不可用**(`eslint` 未在依赖中安装),不要把它当验收手段。
````

**改了什么:**

- **明确为"审查型(只读)"任务**:原文"审查一下"可能被执行者误解为"顺手改/重构"。优化后开篇即锁定"只读、不改代码,系统挖缺陷",并把 `reportBuilder.ts` 这类"乱代码"显式标为"只指出、不重写"。
- **注入真实文件与符号**:把"订单这块"展开为确凿路径与函数——`orders.service.ts`(`listOrdersWithItems`/`getOrder`)、`orders.controller.ts`(两个路由)、`checkout.ts`、`db/client.ts`(`Order`/`OrderItem`)、`reportBuilder.ts`、`middleware.ts`、`OrdersTable.tsx`,执行者无需重新摸索定位。
- **划定主审/关联/不审三层范围**:既覆盖订单数据流必看的关联文件(报表、鉴权中间件、前端展示),又把 auth 内部、主题、Dashboard 无关部分排除,缩小爆炸半径、避免泛读全库。
- **给出 6 个系统排查维度并锚定到具体行**:把"找 bug"细化为 越权(IDOR)/业务逻辑与数据一致/边界异常/错误处理/性能(N+1)/回归盲区,并点到 `orders.controller.ts:15`、`reportBuilder.ts`、`orders.service.ts:18-20` 等真实热点,直接对应评分卡 `defect_coverage`。
- **要求每条发现给硬证据**:`文件:行`+严重度+原因+修法+复现路径,并按严重度排序、附覆盖声明,避免"全审过了"的错觉。
- **校正验收命令的真实可用性**:核对 `package.json` 与依赖——`npm run build`(tsc)可用;`npm test`(vitest)已装但**仓库无测试文件**;`npm run lint`(eslint)**依赖缺失不可跑**,明确提示不要用它当验收,避免给出跑不起来的命令。

**⚠️ 需用户拍板:**

- ⚠️ **只审查还是顺带修复?** 默认按"只读审查、不改代码"产出报告。若你希望对确认的高危项(如越权)直接给补丁/PR,请说明,我再据此调整为"审查+修复"型提示。
- ⚠️ **审查广度/严重度门槛?** 默认覆盖订单核心+关联(报表/鉴权/前端展示)全维度、含中低风险。若你只想要"高危优先、快速过一遍",可缩窄到 越权+数据一致 两项,请指明。
- ⚠️ **前端 `OrdersTable.tsx` 是否纳入?** 默认纳入(仅就订单数据渲染健壮性)。若本次只关心后端订单逻辑,可剔除。

---

