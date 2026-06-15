# 真实优化示例

> 下面每个例子都是 `/优化` 引擎在评测 fixture(`eval/fixtures/sample-app/`,一个小型全栈 TS 应用)上**真实跑出来**的结果,由 `scripts/make-examples.ts` 从评测产物自动生成,**未手工修改**。
> 重新生成:`npm run examples`。

一句话粗糙需求 →(探查真实代码)→ 清晰、具体、扎根真实文件、标好范围与待拍板项的可执行提示。

## 1. 修登录 bug(无复现/无文件)

**原始需求:** 「修一下登录的 bug」

自评清晰度 **4/40 → 39/40** · 独立裁判 **39/40** · 扎根核验 18/18 真实,0 编造

**优化后(可直接执行的提示):**

````markdown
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
- `src/server/auth/password.ts`(scrypt/timingSafeEqual 校验逻辑正确,勿动)。
- `login.ts` 故意返回的统一错误文案「邮箱或口令不正确」(防用户枚举,保持)。
- `Session` 接口的字段名 `token / userId / expiresAt`、`createSession/getSession/isSessionValid/destroySession` 的**导出签名**(它们被 `login.ts`、`middleware.ts` 依赖)。
- 任何与登录无关的文件(orders、reports、web 等)。

## 约束
- 最小改动,只动必要行;不顺手重构、不改公共 API、不引入新依赖(本仓仅有 express/react/tsx/typescript/vitest)。
- 若选方案 A,需 grep 确认没有别处把 `expiresAt` 当作「秒」消费(目前仅 `isSessionValid` 读它);若有,一并对齐。
- 保持 TypeScript 严格风格与现有 import 习惯(相对路径带 `.ts` 后缀)。

## 步骤
1. **复现**:先写一个失败用例证明现状——`createSession(...)` 后 `isSessionValid(session)` 当前返回 `false`(本不该)。
2. **修复**:按选定方案统一单位,并修正注释/类型文档。
3. **回归自检**:确认过期场景仍为 `false`(可构造一个 `expiresAt` 已过去的 session 断言无效);确认 `requireAuth` 对带有效 token 的请求会调用 `next()` 而非 401。
4. **顺带核查**:快速过一遍 `login.ts` / `middleware.ts`,确认除单位问题外没有第二处导致登录失败的缺陷;如发现,先记录到总结、不擅自扩大改动。

## 验收标准(必须贴真实输出)
> ⚠️ 本仓当前**未安装 `node_modules`**,且 `eslint` 未在依赖中声明——**不要**用 `npm run lint` 当验收(跑不起来)。
1. 先 `npm install`(确认成功)。
2. 新增测试文件 `src/server/auth/session.test.ts`(vitest),至少断言:
   - 新建会话:`isSessionValid(createSession("u1"))` === `true`;
   - 过期会话:手工构造 `expiresAt` 早于当前时间的 `Session`,`isSessionValid(...)` === `false`;
   - (可选端到端)用伪造的 `req`(`authorization: "Bearer <token>"`)调用 `requireAuth`,断言对有效会话调用了 `next()` 且未 `res.status(401)`。
3. 跑 `npm test`,贴出 vitest 通过输出。
4. 跑 `npm run build`(`tsc`),贴出无类型错误的输出。
5. 在总结里说明:选了哪个方案、改了哪几行、是否发现第二处问题、哪些文件**未**改动。
````

**改了什么:**

- **定位真实根因**:探查 `src/server/auth/` 后发现登录 bug 的本质是会话过期时间**单位不一致**——`createSession` 以秒存 `expiresAt`,`isSessionValid` 以毫秒比较,使新会话恒被判为过期、`requireAuth` 恒 401。原始「修一下登录的 bug」完全没有指向。
- **注入真实文件/符号/行号**:`session.ts:24/37`、`middleware.ts:15`、`login.ts:14`、`index.ts:11` 及调用链,执行者无需再找。
- **明确范围与禁区**:钉死只改 `session.ts` 的时间单位;保护 `password.ts`、统一错误文案、导出签名与无关模块。
- **补全可执行验收**:发现仓库**没装 `node_modules`** 且 `eslint` 未声明,故**剔除 `npm run lint`**(否则是跑不通的假验收),改用 `npm install` → 新增 `session.test.ts` → `npm test` → `npm run build`,并要求贴真实输出。
- **强化缺陷覆盖**:要求先写失败用例复现,再覆盖「新会话有效 + 过期会话无效 + requireAuth 端到端」边界与回归,并顺带排查是否存在第二处登录缺陷。
- **轻量护栏(认证属风险区但改动小)**:先复述确认根因→最小改动→回归自检,但不堆砌重型流程。

**⚠️ 需用户拍板:**

`)**:只在 `src/server/auth/session.ts` 内统一时间单位——
- 方案 A:`createSession` 改为以毫秒记录 `expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000`,`isSessionValid` 保持 `Date.now() < session.expiresAt`;或
- 方案 B:`isSessionValid` 改为 `Math.floor(Date.now() / 1000) < session.expiresAt`,`createSession` 保持秒。
同步修正 `session.ts` 内关于单位的注释/`Session.expiresAt` 文档,使其与实现一致。

**绝不改**:
- `src/server/auth/password.ts`(scrypt/timingSafeEqual 校验逻辑正确,勿动)。
- `login.ts` 故意返回的统一错误文案「邮箱或口令不正确」(防用户枚举,保持)。
- `Session` 接口的字段名 `token / userId / expiresAt`、`createSession/getSession/isSessionValid/destroySession` 的**导出签名**(它们被 `login.ts`、`middleware.ts` 依赖)。
- 任何与登录无关的文件(orders、reports、web 等)。

## 约束
- 最小改动,只动必要行;不顺手重构、不改公共 API、不引入新依赖(本仓仅有 express/react/tsx/typescript/vitest)。
- 若选方案 A,需 grep 确认没有别处把 `expiresAt` 当作「秒」消费(目前仅 `isSessionValid` 读它);若有,一并对齐。
- 保持 TypeScript 严格风格与现有 import 习惯(相对路径带 `.ts` 后缀)。

## 步骤
1. **复现**:先写一个失败用例证明现状——`createSession(...)` 后 `isSessionValid(session)` 当前返回 `false`(本不该)。
2. **修复**:按选定方案统一单位,并修正注释/类型文档。
3. **回归自检**:确认过期场景仍为 `false`(可构造一个 `expiresAt` 已过去的 session 断言无效);确认 `requireAuth` 对带有效 token 的请求会调用 `next()` 而非 401。
4. **顺带核查**:快速过一遍 `login.ts` / `middleware.ts`,确认除单位问题外没有第二处导致登录失败的缺陷;如发现,先记录到总结、不擅自扩大改动。

## 验收标准(必须贴真实输出)
> ⚠️ 本仓当前**未安装 `node_modules`**,且 `eslint` 未在依赖中声明——**不要**用 `npm run lint` 当验收(跑不起来)。
1. 先 `npm install`(确认成功)。
2. 新增测试文件 `src/server/auth/session.test.ts`(vitest),至少断言:
   - 新建会话:`isSessionValid(createSession("u1"))` === `true`;
   - 过期会话:手工构造 `expiresAt` 早于当前时间的 `Session`,`isSessionValid(...)` === `false`;
   - (可选端到端)用伪造的 `req`(`authorization: "Bearer <token>"`)调用 `requireAuth`,断言对有效会话调用了 `next()` 且未 `res.status(401)`。
3. 跑 `npm test`,贴出 vitest 通过输出。
4. 跑 `npm run build`(`tsc`),贴出无类型错误的输出。
5. 在总结里说明:选了哪个方案、改了哪几行、是否发现第二处问题、哪些文件**未**改动。
</OPTIMIZED>

<SCORECARD>
{
  "dimensions": {
    "intent":             {"before": 2, "after": 5},
    "goal":               {"before": 1, "after": 5},
    "context_files":      {"before": 0, "after": 5},
    "scope":              {"before": 0, "after": 5},
    "constraints":        {"before": 0, "after": 5},
    "acceptance":         {"before": 0, "after": 5},
    "ambiguity_flagging": {"before": 0, "after": 4},
    "defect_coverage":    {"before": 1, "after": 5}
  }
}
</SCORECARD>

<CHANGES>
- **定位真实根因**:探查 `src/server/auth/` 后发现登录 bug 的本质是会话过期时间**单位不一致**——`createSession` 以秒存 `expiresAt`,`isSessionValid` 以毫秒比较,使新会话恒被判为过期、`requireAuth` 恒 401。原始「修一下登录的 bug」完全没有指向。
- **注入真实文件/符号/行号**:`session.ts:24/37`、`middleware.ts:15`、`login.ts:14`、`index.ts:11` 及调用链,执行者无需再找。
- **明确范围与禁区**:钉死只改 `session.ts` 的时间单位;保护 `password.ts`、统一错误文案、导出签名与无关模块。
- **补全可执行验收**:发现仓库**没装 `node_modules`** 且 `eslint` 未声明,故**剔除 `npm run lint`**(否则是跑不通的假验收),改用 `npm install` → 新增 `session.test.ts` → `npm test` → `npm run build`,并要求贴真实输出。
- **强化缺陷覆盖**:要求先写失败用例复现,再覆盖「新会话有效 + 过期会话无效 + requireAuth 端到端」边界与回归,并顺带排查是否存在第二处登录缺陷。
- **轻量护栏(认证属风险区但改动小)**:先复述确认根因→最小改动→回归自检,但不堆砌重型流程。
</CHANGES>

<DECISIONS>
- ⚠️ **统一时间单位的方向**(改变实现细节与 `Session.expiresAt` 语义):
  - **A(推荐默认)**:`expiresAt` 统一为**毫秒**(`createSession` 用 `Date.now() + TTL*1000`)。理由:与 JS 原生 `Date.now()` 一致、`isSessionValid` 无需反复换算、不易再踩单位坑。
  - **B**:`expiresAt` 保持**秒**,改 `isSessionValid` 为 `Math.floor(Date.now()/1000) < expiresAt`。保留原注释「以秒记录」的语义。
  - 两者都能修好;若担心有外部消费方按「秒」读取 `expiresAt`,选 B 更稳(但本仓现状仅内部使用,故推荐 A)。

---

## 2. 性能优化一下(无目标/无指标)

**原始需求:** 「性能优化一下」

自评清晰度 **1/40 → 38/40** · 独立裁判 **38/40** · 扎根核验 21/21 真实,0 编造

**优化后(可直接执行的提示):**

````markdown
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
- **不新增任何依赖**:现有 deps 仅 `express`/`react`/`react-dom`,devDeps 仅 `tsx`/`typescript`/`vitest`/`@types/*`。需要新依赖就先停下来列出待批。
- 这是内存版 DB(`db/client.ts` 注释:真实项目会换真数据库)。**不要**把它替换成真实数据库或加索引层(那是另一项工作,除非选了决策 A 的 C 选项)。在内存模型内做批量化即可。
- 最小改动:只动必要行,不重排/重命名无关代码。

**步骤**
1. 先读 `orders.service.ts`、`orders.controller.ts`、`db/client.ts`,复述清楚:`listByUser` 返回什么顺序、`OrderWithItems` 各字段从哪来,确认改完输出**逐字段等价**。
2. 实现批量化(按 `<DECISIONS>` 的 A/B 选择):一次性取到该用户全部订单的明细,在内存中按 `orderId` 用 `Map` 分组,再组装 `items` 与 `itemCount`。
3. `grep` 全仓 `listOrdersWithItems`、`db.orderItems` 的调用点,确认无遗漏、无签名不一致。
4. 自检分支:见验收标准逐条核对。

**验收标准(注意:本仓当前未安装依赖、且无任何测试文件)**
- 先 `npm install`(仓库无 `node_modules`、无 lockfile,任何脚本在此之前都跑不起来)。
- `npm run build`(= `tsc -p tsconfig.json`,`noEmit` 类型检查)必须零错误。贴真实输出。
- **新增一个 vitest 测试**(本仓现无测试;`vitest` 已在 devDeps),建议放 `src/server/orders/orders.service.test.ts`,断言:
  1. **行为等价**:给 db 播种 N 个订单(各含 0/1/多个明细)后,`listOrdersWithItems` 的输出与改动前**深度相等**(items 内容、`itemCount`、订单顺序一致)。
  2. **N+1 已消除**:明细的取数次数**与订单数无关**(例如通过计数包装/spy 证明:订单从 3 增到 30,明细查询次数不随之线性增长)。
  3. **分支覆盖**:用户无订单 → 返回 `[]`;某订单 0 明细 → `items: []`、`itemCount: 0`;**明细不串单**(A 单的 item 不能出现在 B 单);`itemCount === items.length`;不混入其他用户的订单/明细。
  - 跑 `npm test`(= `vitest run`)全绿,贴真实输出。
- ⚠️ **不要**用 `npm run lint` 当验收:`package.json` 写了 `"lint": "eslint src"`,但 `eslint` **不在依赖里**,这条命令跑不起来。除非你先确认 `eslint` 可用,否则跳过它。

**首尾重申(硬约束)**:① 不改对外行为/响应结构/订单顺序;② 不新增依赖、不动共享方法签名;③ 改完必须贴出真实的 build + 测试输出,否则不算完成。
````

**改了什么:**

- **把"性能优化一下"落到真实瓶颈**:探查代码库后锁定 README 确认的"订单列表页慢" = `src/server/orders/orders.service.ts:15-23` 的 N+1 查询(逐单调用 `db.orderItems.listByOrder`),给出真实文件、函数、行号,而非泛泛"优化性能"。
- **明确目标可判定**:从模糊的"更快"变成"明细查询次数与订单数无关(O(订单数)→ 常数)且对外行为不变"。
- **划定范围与硬禁区**:只改 `listOrdersWithItems`;保护 `OrderWithItems` 结构、`{ orders }` 响应形状/订单顺序、`db/client.ts` 共享方法签名、前端消费方式;明确不顺手重构 `reportBuilder.ts` / 不动鉴权。
- **注入本库真实约束**:ESM NodeNext 的 `.ts` 显式扩展名写法、`strict`、禁新依赖(列出真实 deps/devDeps)、内存 DB 不要换真库。
- **校正验收命令的真实性**(本技能重点):指出仓库无 `node_modules`/lockfile,须先 `npm install`;指出仓库**无任何测试文件**,要求新增 vitest 测试;并标出 `npm run lint` 因 `eslint` 不在依赖中而**跑不起来**,不能当验收。
- **强化业务正确性覆盖**:把"性能优化"扩成"行为等价 + 分支清单"(空订单、0 明细、不串单、不跨用户、itemCount 一致),要求断言真实期望输出而非"能跑通"。
- **暴露需拍板项**:把"优化到什么范围"和"在哪一层改"显式列为决策,不替用户默默扩大范围。

**⚠️ 需用户拍板:**

` 的 A/B 选择):一次性取到该用户全部订单的明细,在内存中按 `orderId` 用 `Map` 分组,再组装 `items` 与 `itemCount`。
3. `grep` 全仓 `listOrdersWithItems`、`db.orderItems` 的调用点,确认无遗漏、无签名不一致。
4. 自检分支:见验收标准逐条核对。

**验收标准(注意:本仓当前未安装依赖、且无任何测试文件)**
- 先 `npm install`(仓库无 `node_modules`、无 lockfile,任何脚本在此之前都跑不起来)。
- `npm run build`(= `tsc -p tsconfig.json`,`noEmit` 类型检查)必须零错误。贴真实输出。
- **新增一个 vitest 测试**(本仓现无测试;`vitest` 已在 devDeps),建议放 `src/server/orders/orders.service.test.ts`,断言:
  1. **行为等价**:给 db 播种 N 个订单(各含 0/1/多个明细)后,`listOrdersWithItems` 的输出与改动前**深度相等**(items 内容、`itemCount`、订单顺序一致)。
  2. **N+1 已消除**:明细的取数次数**与订单数无关**(例如通过计数包装/spy 证明:订单从 3 增到 30,明细查询次数不随之线性增长)。
  3. **分支覆盖**:用户无订单 → 返回 `[]`;某订单 0 明细 → `items: []`、`itemCount: 0`;**明细不串单**(A 单的 item 不能出现在 B 单);`itemCount === items.length`;不混入其他用户的订单/明细。
  - 跑 `npm test`(= `vitest run`)全绿,贴真实输出。
- ⚠️ **不要**用 `npm run lint` 当验收:`package.json` 写了 `"lint": "eslint src"`,但 `eslint` **不在依赖里**,这条命令跑不起来。除非你先确认 `eslint` 可用,否则跳过它。

**首尾重申(硬约束)**:① 不改对外行为/响应结构/订单顺序;② 不新增依赖、不动共享方法签名;③ 改完必须贴出真实的 build + 测试输出,否则不算完成。
</OPTIMIZED>

<SCORECARD>
{
  "dimensions": {
    "intent":             {"before": 1, "after": 5},
    "goal":               {"before": 0, "after": 5},
    "context_files":      {"before": 0, "after": 5},
    "scope":              {"before": 0, "after": 5},
    "constraints":        {"before": 0, "after": 5},
    "acceptance":         {"before": 0, "after": 4},
    "ambiguity_flagging": {"before": 0, "after": 5},
    "defect_coverage":    {"before": 0, "after": 4}
  }
}
</SCORECARD>

<CHANGES>
- **把"性能优化一下"落到真实瓶颈**:探查代码库后锁定 README 确认的"订单列表页慢" = `src/server/orders/orders.service.ts:15-23` 的 N+1 查询(逐单调用 `db.orderItems.listByOrder`),给出真实文件、函数、行号,而非泛泛"优化性能"。
- **明确目标可判定**:从模糊的"更快"变成"明细查询次数与订单数无关(O(订单数)→ 常数)且对外行为不变"。
- **划定范围与硬禁区**:只改 `listOrdersWithItems`;保护 `OrderWithItems` 结构、`{ orders }` 响应形状/订单顺序、`db/client.ts` 共享方法签名、前端消费方式;明确不顺手重构 `reportBuilder.ts` / 不动鉴权。
- **注入本库真实约束**:ESM NodeNext 的 `.ts` 显式扩展名写法、`strict`、禁新依赖(列出真实 deps/devDeps)、内存 DB 不要换真库。
- **校正验收命令的真实性**(本技能重点):指出仓库无 `node_modules`/lockfile,须先 `npm install`;指出仓库**无任何测试文件**,要求新增 vitest 测试;并标出 `npm run lint` 因 `eslint` 不在依赖中而**跑不起来**,不能当验收。
- **强化业务正确性覆盖**:把"性能优化"扩成"行为等价 + 分支清单"(空订单、0 明细、不串单、不跨用户、itemCount 一致),要求断言真实期望输出而非"能跑通"。
- **暴露需拍板项**:把"优化到什么范围"和"在哪一层改"显式列为决策,不替用户默默扩大范围。
</CHANGES>

<DECISIONS>
- ⚠️ **优化范围有多大**(原始需求只说"性能优化",不改实现层级就无法定):
  - A) 仅修订单列表 N+1(`listOrdersWithItems`)—— **推荐默认**。这是 README 唯一明确的慢点,爆炸半径最小、最贴合原意。
  - B) A + 顺带修 `reportBuilder.ts:23-26` 的同款 N+1(但该文件另被标"待重构",混在一起易扩大改动)。
  - C) A + 把 `db/client.ts` 的 `Array.filter/find`(O(n) 线性扫描)索引化(加 `Map`)—— 收益更大但要动被 auth/reports 共享的核心文件,风险与回归面更高。
- ⚠️ **在哪一层做批量化**(决定改哪些文件):
  - A) 全部在 service 层完成:一次取数 + 内存 `Map` 分组,**不动 `db/client.ts`** —— **推荐默认**(改动最小、爆炸半径最小)。
  - B) 给 `db.orderItems` **追加** `listByOrders(orderIds)` 批量方法(更像真实 DAO,但要动共享的 `db/client.ts`,仅追加、不改既有签名)。

---

## 3. 清理旧数据(破坏性/不可逆)

**原始需求:** 「把数据库里没用的旧订单清理掉」

自评清晰度 **2/40 → 35/40** · 独立裁判 **38/40** · 扎根核验 19/19 真实,0 编造

**优化后(可直接执行的提示):**

````markdown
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
   - 清理入口做成**显式、可控**:一个带"判定条件 + 干跑(dry-run,只返回将被影响的订单清单和计数,不实际删)"的函数;真正执行前打印/返回受影响订单数。
4. 同步所有引用:`grep` 全仓订单读取点,确认新增字段/过滤不破坏 `orders.service.ts`、`reportBuilder.ts`、`orders.controller.ts`、`src/web/components/OrdersTable.tsx`。

**范围**
- **改**:`src/server/db/client.ts`(新增删除/归档方法);新增一个 cleanup 函数及其单测(vitest)。
- **绝不改**:认证模块(`src/server/auth/*`)、`checkout.ts`(支付未实现,与本任务无关)、前端主题/无关组件。不顺手重构 N+1、不动 `reportBuilder.ts` 的统计逻辑(除非删除口径要求,且需先说明)。

**约束**
- TypeScript、ESM、`.ts` 显式后缀 import(对齐现有写法);**不新增任何依赖**(当前仅 express/react;`vitest` 已装可写测试)。
- 删除/归档必须**幂等**且有**干跑模式**;默认**软删除/可回退**优先于物理删除。
- 不引入定时自动删除(除非用户明确要)——先提供手动可控入口。

**验收标准**
- `npm run build`(tsc,真实可用)通过,无类型错误。
- **新增 vitest 单测**(`vitest` 已在 devDependencies;仓内目前无测试文件,需自建),逐条覆盖分支并断言真实期望:
  - 命中条件的订单被清理/归档;**不**命中(如近期订单、`paid` 订单按口径应保留的)**不受影响**;空集/边界(恰好等于阈值)、明细(`orderItems`)的级联处理;干跑不改数据。
  - 回归:清理后 `listOrdersWithItems`/`getOrder` 与 `reportBuilder` 行为符合预期(贴出真实测试输出为证)。
- ⚠️ 不要用 `npm run lint` 作为验收——`eslint` 未在依赖中安装,该脚本跑不起来。
- 提交时附"受影响订单数 + 删除/归档方式 + 是否可回退"的说明。
````

**改了什么:**

- **点破核心事实**:原文假设"数据库里有订单可删",但仓内 DB 是内存数组(`db/client.ts:30`)且 `db.orders` 根本**没有删除方法**(只有 `listByUser`/`findById`)——把"调用现成清理"纠正为"需新增能力,且先确认真实数据存储",避免执行者对着不存在的 `DELETE` 臆造。
- **触发风险闸(破坏性删除)**:加了"先探索复述→等用户拍板→干跑→可回退/软删除→缩小爆炸半径"的全套护栏,因为这是不可逆数据操作。
- **注入真实锚点**:订单模型字段(`status`/`createdAt`,`db/client.ts:12-18`)、报表回归面(`reportBuilder.ts:13,19-22`)、消费方与路由,执行者无需再找。
- **把"没用/旧"拆成可判定口径**,并明确放进待拍板项,而非让执行者擅自定义删除范围。
- **修正验收命令**:`npm run build` 可用;指出仓内**无测试文件需自建** vitest;并排除跑不起来的 `npm run lint`(eslint 未安装)。
- **业务缺陷覆盖**:要求逐分支测(命中/不命中/边界/空集/明细级联/干跑不改数据)并验证报表回归,而非"能编译即可"。

**⚠️ 需用户拍板:**

` 三项**(判定口径 / 时间阈值 / 删除方式)——这是只有用户能定的取舍,**确认前不写删除逻辑**。
3. 按确认口径实现:
   - 在 `src/server/db/client.ts` 的 `db.orders` 上新增方法(命名/风格对齐既有 `findById`/`listByUser`)。**若采用软删除**:给 `Order` 加可空字段(如 `archivedAt?: number`)而非物理移除,并让 `listByUser`/`findById` 默认过滤掉已归档项,以免破坏现有读取语义。
   - 清理入口做成**显式、可控**:一个带"判定条件 + 干跑(dry-run,只返回将被影响的订单清单和计数,不实际删)"的函数;真正执行前打印/返回受影响订单数。
4. 同步所有引用:`grep` 全仓订单读取点,确认新增字段/过滤不破坏 `orders.service.ts`、`reportBuilder.ts`、`orders.controller.ts`、`src/web/components/OrdersTable.tsx`。

**范围**
- **改**:`src/server/db/client.ts`(新增删除/归档方法);新增一个 cleanup 函数及其单测(vitest)。
- **绝不改**:认证模块(`src/server/auth/*`)、`checkout.ts`(支付未实现,与本任务无关)、前端主题/无关组件。不顺手重构 N+1、不动 `reportBuilder.ts` 的统计逻辑(除非删除口径要求,且需先说明)。

**约束**
- TypeScript、ESM、`.ts` 显式后缀 import(对齐现有写法);**不新增任何依赖**(当前仅 express/react;`vitest` 已装可写测试)。
- 删除/归档必须**幂等**且有**干跑模式**;默认**软删除/可回退**优先于物理删除。
- 不引入定时自动删除(除非用户明确要)——先提供手动可控入口。

**验收标准**
- `npm run build`(tsc,真实可用)通过,无类型错误。
- **新增 vitest 单测**(`vitest` 已在 devDependencies;仓内目前无测试文件,需自建),逐条覆盖分支并断言真实期望:
  - 命中条件的订单被清理/归档;**不**命中(如近期订单、`paid` 订单按口径应保留的)**不受影响**;空集/边界(恰好等于阈值)、明细(`orderItems`)的级联处理;干跑不改数据。
  - 回归:清理后 `listOrdersWithItems`/`getOrder` 与 `reportBuilder` 行为符合预期(贴出真实测试输出为证)。
- ⚠️ 不要用 `npm run lint` 作为验收——`eslint` 未在依赖中安装,该脚本跑不起来。
- 提交时附"受影响订单数 + 删除/归档方式 + 是否可回退"的说明。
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
    "defect_coverage":    {"before": 0, "after": 4}
  }
}
</SCORECARD>

<CHANGES>
- **点破核心事实**:原文假设"数据库里有订单可删",但仓内 DB 是内存数组(`db/client.ts:30`)且 `db.orders` 根本**没有删除方法**(只有 `listByUser`/`findById`)——把"调用现成清理"纠正为"需新增能力,且先确认真实数据存储",避免执行者对着不存在的 `DELETE` 臆造。
- **触发风险闸(破坏性删除)**:加了"先探索复述→等用户拍板→干跑→可回退/软删除→缩小爆炸半径"的全套护栏,因为这是不可逆数据操作。
- **注入真实锚点**:订单模型字段(`status`/`createdAt`,`db/client.ts:12-18`)、报表回归面(`reportBuilder.ts:13,19-22`)、消费方与路由,执行者无需再找。
- **把"没用/旧"拆成可判定口径**,并明确放进待拍板项,而非让执行者擅自定义删除范围。
- **修正验收命令**:`npm run build` 可用;指出仓内**无测试文件需自建** vitest;并排除跑不起来的 `npm run lint`(eslint 未安装)。
- **业务缺陷覆盖**:要求逐分支测(命中/不命中/边界/空集/明细级联/干跑不改数据)并验证报表回归,而非"能编译即可"。
</CHANGES>

<DECISIONS>
- ⚠️ **"没用"如何判定**:A) 仅 `status === "cancelled"` 的订单(语义最干净、误删风险最低,**推荐默认**);B) cancelled + 超期仍 `pending` 未支付的;C) 其他自定义条件。建议 A,因为删 `paid`/`shipped` 会动账务与报表口径。
- ⚠️ **"旧"的时间阈值**:按 `createdAt` 早于 N 天。A) 365 天(**推荐默认**,保守);B) 180 天;C) 90 天。阈值直接决定删除量,需你定。
- ⚠️ **删除方式(不可逆程度)**:A) **软删除/归档**——加 `archivedAt` 标记 + 读取时过滤,可回退(**推荐默认**,数据安全);B) 物理删除,不可恢复。除非你确认数据无需留存,否则建议 A。

---

## 4. 审查订单模块(review 意图)

**原始需求:** 「审查一下订单这块的代码」

自评清晰度 **5/40 → 38/40** · 独立裁判 **39/40** · 扎根核验 21/21 真实,0 编造

**优化后(可直接执行的提示):**

````markdown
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
2. **业务逻辑正确性** — `buildSalesReport()` 的统计口径:`onlyPaid` 过滤、`total/cnt/avg` 计算、`byStatus` 累计、对 `status` 字面量(`Order.status` 仅 `pending|paid|shipped|cancelled`)的判断是否有笔误/松散比较(`==`)导致的错算。
3. **完整性 / 未实现路径** — `checkout()` 直接抛错(支付未接入):核对是否有调用方/路由会因此在运行时崩,以及"创建订单"全链路是否缺失。
4. **性能** — `listOrdersWithItems()`(`orders.service.ts:15-23`)的 N+1 查询(每单一次 `listByOrder`),评估真实数据规模下的影响与改法方向。
5. **边界 / 错误路径** — 空结果、不存在的 id、缺失/畸形入参(如 `:id` 非法)、`getOrder` 返回 `undefined` 的处理是否完备。
6. **覆盖盲区** — 哪些分支/场景当前完全没有处理或没有测试(本仓暂无任何测试文件),显式列出。

## 输出格式(每条发现都要可核验)
- 按**严重程度排序**(高 / 中 / 低),每条给:`文件:行` + 一句话问题 + **为什么是问题(影响/触发条件)** + **建议修法方向**。
- 安全/越权类要给**可复现路径**(示例请求或调用链,如:用户 A 的 token 请求 `GET /api/orders/<用户B的订单id>`)。
- 区分**确证问题**与**疑似问题**;疑似的要写清判断依据,不要瞎报、也不要把代码风格问题(命名乱、`var`)拔高成缺陷——风格类单独归到「次要/可选重构」。
- 结尾给**覆盖声明**:审了哪些文件/范围、哪些**没看及原因**,避免"全审过了"的错觉。

## 约束 / 注意
- **只读审查,不改文件、不重构**(`reportBuilder.ts` 虽写得乱,默认只指出问题、给方向,不动手)。
- 结论必须扎根真实代码与真实符号;用到的类型/方法名先在仓里确认(如 `db.orders.findById`、`Order.userId`)。
- **不要把 `npm run lint` 当验证手段**:`eslint` 未在 `devDependencies` 中、无法运行。
- 若要给"可复现"证据,可写一个最小 `vitest` 用例(`vitest` 在 devDependencies,但本仓当前**无测试文件且未 `npm install`**),需说明"装好依赖后可跑",别声称已跑通。

## 完成标准(验收)
- 订单三文件 + `reportBuilder.ts` 每个都给出审查结论(含"未发现问题"也要明说)。
- 至少对**权限/越权**和**报表统计正确性**两条主线给出明确判定与 `文件:行` 证据。
- 给出覆盖声明与一份按严重度排序的问题清单;不展示证据的发现不计入结论。
````

**改了什么:**

- **明确为"审查型(只读)"任务**:原文"审查一下"易被执行者理解成"顺手改",这里钉死"只读、产出审查报告、不改文件",并把目标定为"系统挖业务/安全缺陷 + 给证据"。
- **把"订单这块"落到真实文件**:定位到 `src/server/orders/` 三文件,并补上触及订单数据的 `reports/reportBuilder.ts` 与依赖面(`db/client.ts`、`auth/middleware.ts`、`index.ts`),写明真实路由与函数名,执行者无需再找。
- **划清范围与禁区**:明确不审前端与 auth 内部实现,避免铺开通审全库。
- **给出系统排查维度并植入真实疑点**:把 `/api/orders/:id` 的归属校验缺失(疑似 IDOR)、`listOrdersWithItems` 的 N+1、`checkout()` 未实现、`buildSalesReport` 统计口径列为重点排查面——以"需核验并给证据"的方式给出,而非替执行者下结论。
- **规定可核验的产出格式**:`文件:行` + 严重度 + 原因 + 修法 + 可复现路径 + 覆盖声明,并要求区分"确证/疑似"、把风格问题与缺陷分开。
- **修正验收口径,避免给跑不通的命令**:指出 `eslint` 不在依赖中、`npm run lint` 不可用;`vitest` 虽在 devDependencies 但当前无测试文件且未安装依赖,最小复现用例需注明"装依赖后可跑"。

**⚠️ 需用户拍板:**

- ⚠️ **审查范围边界**:A) 仅 `src/server/orders/` 三文件;B) orders/ + 触及订单的 `reportBuilder.ts` + 读懂依赖(`db/client.ts`、`auth/middleware.ts`)**(推荐默认)**;C) 整个 `src/server/`。推荐 B——报表直接消费订单数据、最可能藏统计类业务缺陷,而纳入全 server 会稀释订单主线。
- ⚠️ **是否产出代码质量/重构建议**:A) 只报功能性缺陷(安全/逻辑/数据/性能)**(推荐默认)**;B) 缺陷 + 一份 `reportBuilder.ts` 重构清单。推荐 A——更贴合"审查"诉求;`reportBuilder` 写法乱属可选项,可单列"次要"。
- ⚠️ **发现高危越权后是否顺手修**:A) 只审不改、仅给修法方向**(推荐默认)**;B) 允许对确证的高危项(如订单越权)直接给出最小补丁。推荐 A——保持审查只读、由你看完证据再决定要不要改。

---

