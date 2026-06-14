# 真实优化示例

> 下面每个例子都是 `/优化` 引擎在评测 fixture(`eval/fixtures/sample-app/`,一个小型全栈 TS 应用)上**真实跑出来**的结果,由 `scripts/make-examples.ts` 从评测产物自动生成,**未手工修改**。
> 重新生成:`npm run examples`。

一句话粗糙需求 →(探查真实代码)→ 清晰、具体、扎根真实文件、标好范围与待拍板项的可执行提示。

## 1. 修登录 bug(无复现/无文件)

**原始需求:** 「修一下登录的 bug」

自评清晰度 **1/35 → 33/35**

**优化后(可直接执行的提示):**

````markdown
## 目标
修复登录后会话立即失效的 bug:用户能成功登录拿到 token,但带着该 token 访问任何受保护接口都被判为"未登录或会话已过期"(HTTP 401)。根因是 **会话过期时间的单位不一致**——签发时用「秒」,校验时用「毫秒」。

## 根因(已定位,请先复述确认)
在 `src/server/auth/session.ts` 中:
- `createSession()`(约 18–28 行)把 `expiresAt` 存为**秒级**时间戳:
  `expiresAt: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS`(`SESSION_TTL_SECONDS` 见 14 行)。
- `isSessionValid()`(约 35–38 行)却用**毫秒**比较:
  `return Date.now() < session.expiresAt;`

由于 `Date.now()`(毫秒,≈1.7e12)恒大于秒级 `expiresAt`(≈1.7e9),`isSessionValid()` **永远返回 `false`**。于是 `src/server/auth/middleware.ts` 的 `requireAuth()`(15 行调用 `isSessionValid`)对每个请求都返回 401。

请在动手前先**简述你对该根因和影响面的理解**,确认无误后再改。

## 范围
**改这里:**
- `src/server/auth/session.ts`:统一 `createSession()` 与 `isSessionValid()` 的时间单位(见下方〈待确认〉的两种方案,二选一,保持一致即可)。

**绝不改这里(本次无关,且改了会扩大风险):**
- `src/server/auth/password.ts`(`hashPassword`/`verifyPassword` 工作正常,登录密码校验没问题)。
- `src/server/auth/login.ts` 的 `login()` 逻辑、`src/server/auth/middleware.ts` 的 `requireAuth()` 逻辑。
- `src/server/index.ts` 的 `/api/login` 路由。
- 不顺手重构无关代码,只做修复本 bug 的最小改动。

## 约束
- 纯 TypeScript,ESM(`"type": "module"`),import 带 `.ts` 后缀(沿用现有写法)。
- **不要引入新依赖**;继续用 `node:crypto` / 内置 `Date`。
- 保持 `Session` 接口形状不变(`token` / `userId` / `expiresAt: number` 三字段)。`expiresAt` 是导出 `Session` 类型的字段——若改其单位语义,请同步更新第 9 行 `/** 过期时间戳 */` 注释,说明清楚是秒还是毫秒。
- 维持 24 小时有效期(`SESSION_TTL_SECONDS = 24*60*60`)的实际行为。

## 步骤
1. 复述根因与影响面,等确认。
2. 选定单位方案(见〈待确认〉),在 `session.ts` 内统一 `createSession` 与 `isSessionValid`,使两者单位一致;同步修正 `expiresAt` 字段注释。
3. 新增回归测试(项目用 vitest,`npm test` 即 `vitest run`,当前**无任何测试文件**)。建议新建 `src/server/auth/session.test.ts`,至少覆盖:
   - 刚 `createSession()` 出来的会话 `isSessionValid()` 为 `true`;
   - 把 `expiresAt` 改到过去 → `isSessionValid()` 为 `false`;
   - (可选)`requireAuth` 在有效 token 下放行、过期 token 下返回 401。
4. 运行 `npm test` 全绿;可选 `npm run build`(`tsc`)确认类型无误。

## 验收标准
- `npm test` 通过,且新增的会话有效性回归测试覆盖"刚签发即有效 / 过期即失效"。
- 行为冒烟:`POST /api/login` 拿到 token 后,带 `Authorization: Bearer <token>` 访问受 `requireAuth` 保护的接口返回 200(而非修复前的 401)。
- 没弄坏别的:密码校验、登录失败路径(错误邮箱/口令仍返回 401「邮箱或口令不正确」)、`destroySession` 行为不变。
````

**改了什么:**

- **从"登录有 bug"精确到具体根因**:探查代码后定位为 `session.ts` 中 `createSession`(秒)与 `isSessionValid`(毫秒)的时间单位不一致,导致 `isSessionValid` 恒为 `false`、所有受保护请求 401。原始需求完全没有这层信息。
- **注入真实路径与符号**:给出 `session.ts`/`middleware.ts`/`login.ts`/`index.ts` 的真实文件、函数名(`createSession`/`isSessionValid`/`requireAuth`/`login`)和大致行号,执行者无需再找。
- **划定禁区**:明确不要动 `password.ts`、`login()`、`requireAuth()` 逻辑和 `/api/login` 路由,缩小爆炸半径。
- **补全约束**:从代码库推断出 ESM+`.ts` 后缀、无新依赖、保持 `Session` 接口形状等真实约束。
- **定义可验证验收**:指出项目用 vitest 且当前无测试,要求补回归测试 + 登录冒烟 + 回归不破坏,替代"修好就行"。
- **轻量护栏(触及认证,但修复极小)**:要求先复述根因再动手、最小改动;未套用重型分阶段/灰度流程,避免给一行级修复过度加码。

**⚠️ 需用户拍板:**

- ⚠️ **单位统一方向(需你拍板,二选一):**
  - 方案 A(推荐):改 `createSession`,`expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000`,即统一为**毫秒**;`isSessionValid` 不动。更贴合 JS `Date.now()` 习惯。
  - 方案 B:改 `isSessionValid`,`Math.floor(Date.now()/1000) < session.expiresAt`,即统一为**秒**;`createSession` 不动。
  - 两者都能修好且当前无外部代码读取 `expiresAt`。默认按方案 A 执行,如你倾向秒级请告知。

---

## 2. 性能优化一下(无目标/无指标)

**原始需求:** 「性能优化一下」

自评清晰度 **2/35 → 33/35** · 独立裁判 **33/35** · 扎根核验 15/15 真实,0 编造

**优化后(可直接执行的提示):**

````markdown
# 目标
优化 Acme Orders 后端订单列表接口（`GET /api/orders`）的查询性能,消除 README「订单列表页慢」对应的 **N+1 查询**:当前每个订单都单独全表扫描一次明细,整体复杂度约为 O(订单数 × 明细总数)。优化后在**不改变对外行为与返回结构**的前提下,把复杂度降到约 O(订单数 + 明细总数)。

# 范围
**要改:**
- `src/server/orders/orders.service.ts` 中的 `listOrdersWithItems(userId)`:目前在 `for` 循环里逐单调用 `db.orderItems.listByOrder(order.id)`(第 18–21 行),这是 N+1 来源。改为对该用户的所有订单**一次性批量取明细并按 `orderId` 分组**,循环内只做 Map 查表。
- `src/server/db/client.ts`:`db.orderItems.listByOrder` 每次都对 `orderItems` 数组做一遍 `filter`(第 55–57 行)。新增一个批量/分组方法(如 `listByOrders(orderIds: string[]): Map<string, OrderItem[]>`,单趟遍历 `orderItems` 完成分组),供 service 调用;**保留** `listByOrder` 原样以兼容其他调用方。

**不要改(禁区):**
- `listOrdersWithItems` 的**函数签名与返回类型** `OrderWithItems[]`(被 `orders.controller.ts:11` 消费后直接 `res.json`),字段 `items / itemCount` 的含义、顺序与数值必须与现状逐项一致。
- `src/server/db/client.ts` 里的类型定义(`Order` / `OrderItem` / `User`)和现有 `db` 方法的签名;只**新增**方法,不删改既有方法。
- `orders.controller.ts`、`auth/*`、前端 `web/*`:本任务不动。
- `src/server/reports/reportBuilder.ts` 含**同类** N+1(`buildSalesReport` 第 23 行逐单 `listByOrder`),但它另有「代码混乱待重构」的问题——**本次默认不动**,见「待确认」。

# 约束
- **沿用现有技术栈与写法**:ESM、导入带显式 `.ts` 后缀(如 `from "../db/client.ts"`)、`interface` + 具名导出、TypeScript。
- **不引入任何新依赖**;DB 保持「内存数组」实现,不接入真实数据库驱动。
- 保持纯逻辑、无副作用;不改变 `orderItems` 内元素的引用方式导致调用方意外共享/突变。
- 命名与注释风格对齐现有文件(中文注释)。

# 步骤
1. 先**复述**你对 N+1 的理解与改造点,再动手。
2. 在 `db/client.ts` 的 `orderItems` 下新增批量分组方法,单趟遍历构建 `Map<orderId, OrderItem[]>`。
3. 重写 `listOrdersWithItems`:取该用户订单 → 用批量方法一次拿到分组 → 循环内 `map.get(order.id) ?? []` 组装 `OrderWithItems`,`itemCount = items.length`。
4. 自检:对「无明细的订单」「同一订单多条明细」「用户无订单」三种边界,输出与改造前等价。

# 验收标准
- `npm run build`(`tsc -p tsconfig.json`)零类型错误;`npm run lint` 通过。
- 给定同样的内存数据,`listOrdersWithItems` 的返回(订单顺序、每单 `items` 内容与顺序、`itemCount`、`total` 等字段)与改造前**完全一致**。
- 代码层面 `db.orderItems` 的全量遍历次数从「每单一次」降为「整个请求一次」;循环体内不再出现对明细的 `filter`/逐单查询。
- (建议)新增一个 vitest 用例覆盖上述等价性与边界(项目已配 `vitest`,`npm test`)。
````

**改了什么:**

- **锁定真实热点**:把笼统的「性能优化一下」对齐到 README 明确标注的「订单列表页慢」,定位到 `src/server/orders/orders.service.ts` 的 `listOrdersWithItems` N+1(第 18–21 行)与底层 `db/client.ts:listByOrder` 的线性扫描(第 55–57 行)。
- **给出可执行方案**:从「逐单 filter」改为「一次批量分组成 Map,循环内查表」,并把复杂度从 O(订单×明细) 降到 O(订单+明细),而非空泛地说「优化一下」。
- **划清禁区**:明确保住 `listOrdersWithItems` 签名/返回 `OrderWithItems[]`(被 controller 直接 `res.json`)、不动既有 `db` 方法与类型、不动 auth/前端。
- **注入真实约束**:从现有代码推断出 ESM、`.ts` 后缀导入、内存 DB、不加新依赖等本库惯例。
- **补上验收口径**:类型检查/lint 通过 + 返回值逐项等价 + 遍历次数下降 + 建议补 vitest 用例,使「做对了」可验证。
- **暴露歧义**:把「是否一并处理 `reportBuilder.ts` 同类 N+1」「是否做 DB 级索引」上交用户拍板,而非默默扩大范围。

**⚠️ 需用户拍板:**

- ⚠️ **优化范围**:默认只修订单列表这条路径(service + 新增 db 批量方法)。`reportBuilder.ts:buildSalesReport` 存在**同样的 N+1**,但它还混着「代码混乱待重构」,默认**不纳入**本次性能优化以免范围蔓延。是否一并修?(默认:否)
- ⚠️ **DB 改造深度**:默认新增「批量分组方法」即可解决本接口。若你想从根上提速所有按 `orderId`/`userId` 的查询,可改为在 `db/client.ts` 维护索引结构(如 `Map<orderId, OrderItem[]>` 增量维护)——但这会改动 DB 内部实现、影响面更大。是否要做到索引级?(默认:否,仅批量分组)
- ⚠️ **是否要量化基准**:fixture 是内存数据、无现成压测。是否需要执行者补一个最小 benchmark/计数断言来「证明」提速,还是只要逻辑上消除 N+1 即可?(默认:逻辑消除 + 可选 vitest 等价用例)

---

## 3. 清理旧数据(破坏性/不可逆)

**原始需求:** 「把数据库里没用的旧订单清理掉」

自评清晰度 **3/35 → 31/35**

**优化后(可直接执行的提示):**

````markdown
# 任务:为订单实现「清理无用旧订单」能力(扎根本仓真实代码)

## ⚠️ 先读这一条(关键事实,先确认再动手)
本仓的"数据库"其实是 `src/server/db/client.ts` 里的**极简内存版 mock**(文件头注释:"极简内存版 DB —— 仅供 fixture 演示")。订单存在模块私有的 `const orders: Order[]` 与 `const orderItems: OrderItem[]` 数组里,进程重启即清空,**没有真实持久化、没有 ORM、没有迁移、没有连接配置**。因此本任务的合理目标是:**实现"按条件清理订单"的能力(函数/方法)**,而非对真实生产库执行一次性删除。请在动手前先复述你对这一点的理解。

## 目标
在现有内存 DB 之上,新增一个**按"状态 + 时长"条件清理订单**的能力,并连带清理订单关联的明细(`orderItems`),避免产生孤儿数据。删除是不可逆操作,实现时给出干跑/预览能力。

## 范围

**改这里:**
- `src/server/db/client.ts`:在 `db.orders` 上新增清理方法(当前只有 `listByUser`、`findById`,无任何删除方法);需要直接操作模块内的 `orders`、`orderItems` 数组(它们是私有 `const`,只能在本文件内改)。同步清理被删订单的 `orderItems`(按 `orderItem.orderId === order.id` 匹配)。
- 可选(若需对外暴露):`src/server/orders/orders.service.ts` 加一个服务函数封装清理逻辑(参考既有 `listOrdersWithItems` 的写法与 import 风格 `from "../db/client.ts"`)。

**绝不改这里(保护区):**
- `Order` / `OrderItem` 接口的现有字段含义与 `status` 枚举值(`"pending" | "paid" | "shipped" | "cancelled"`)——不要新增/重命名字段除非 `<DECISIONS>` 拍板要软删除。
- `db.orders.listByUser` / `findById`、`db.orderItems.listByOrder` 的现有签名与行为。
- 认证、登录、checkout、reports 等无关模块。
- 不要顺手"修复" `orders.service.ts` 里已知的 N+1 注释问题(那是另一个任务)。

## 约束
- TypeScript,沿用本仓 ESM 风格(import 带 `.ts` 后缀,如 `from "../db/client.ts"`)。
- **不引入新依赖、不接真实数据库**;就在内存 mock 上做。
- 时间字段 `Order.createdAt` 是 **Unix 毫秒数(`number`)**,"旧"用 `Date.now() - createdAt > 阈值` 判断;阈值做成函数参数,不要硬编码魔数。
- 删除前提供**干跑/预览**:能先返回"将被删除的订单列表"而不真正删,确认后再执行;删除方法返回被删条数,便于校验。
- 保持最小改动,不重构无关代码,不改公共路由行为(目前 `orders.controller.ts` 只有 `GET /api/orders`;**是否新增删除路由见 `<DECISIONS>`**)。

## 步骤
1. **先探索复述**:打开上述文件,确认 `Order` 结构、`db.orders` 现有方法、`orderItems` 关联方式,向我复述你对"无用旧订单"将如何定义。
2. 等我在 `<DECISIONS>` 里敲定**清理判定条件**与**硬删/软删**后再写代码。
3. 实现清理方法(含干跑模式 + 级联清理 `orderItems`),保持纯函数式、可单测。
4. 补最小测试:本仓 `package.json` 已含 `vitest` 但**当前无任何测试文件**,新建针对清理逻辑的测试。

## 验收标准
- 给定一组订单,清理方法**只删除符合既定条件**(状态 + 早于阈值)的订单,其它订单与其明细原样保留。
- 被删订单对应的 `orderItems` 同步删除,无孤儿明细残留。
- 干跑模式返回待删列表但不改动数组;执行模式返回实际删除条数。
- 新增的 vitest 测试覆盖:命中条件被删、未命中被保留、级联删除明细、边界(空库/无命中)四类;`npm test` 通过。
- `npx tsc --noEmit`(或本仓既有类型检查脚本)无新增报错。
````

**改了什么:**

- **点明真实存储形态**:原文说"数据库",实查为 `src/server/db/client.ts` 的内存 mock(无 ORM/迁移/持久化),据此把任务从"删生产数据"校正为"实现清理能力",避免执行者误以为要连真库删数据。
- **注入真实符号**:写出 `Order`/`OrderItem` 接口、`status` 枚举四值、`createdAt` 为毫秒数、`db.orders` 仅有 `listByUser`/`findById`(无删除方法)、`orderItems` 经 `orderId` 关联——执行者无需再找。
- **补范围与保护区**:明确改 `db.orders`、可选改 `orders.service.ts`;明确不改枚举/现有签名/认证/checkout,且禁止顺手修 N+1。
- **补约束**:ESM `.ts` 后缀风格、不引依赖、时长阈值参数化、删除前干跑预览、级联清理明细防孤儿。
- **补验收**:命中/未命中/级联/边界四类测试 + `npm test` + 类型检查;并指出本仓当前**零测试文件**,需新建。
- **加风险护栏(按需裁剪版)**:因涉及不可逆删除,要求"先复述理解→等条件拍板→再写",并提供干跑模式;但因实为 fixture,未过度堆砌备份/灰度等重流程。

**⚠️ 需用户拍板:**

` 拍板要软删除。
- `db.orders.listByUser` / `findById`、`db.orderItems.listByOrder` 的现有签名与行为。
- 认证、登录、checkout、reports 等无关模块。
- 不要顺手"修复" `orders.service.ts` 里已知的 N+1 注释问题(那是另一个任务)。

## 约束
- TypeScript,沿用本仓 ESM 风格(import 带 `.ts` 后缀,如 `from "../db/client.ts"`)。
- **不引入新依赖、不接真实数据库**;就在内存 mock 上做。
- 时间字段 `Order.createdAt` 是 **Unix 毫秒数(`number`)**,"旧"用 `Date.now() - createdAt > 阈值` 判断;阈值做成函数参数,不要硬编码魔数。
- 删除前提供**干跑/预览**:能先返回"将被删除的订单列表"而不真正删,确认后再执行;删除方法返回被删条数,便于校验。
- 保持最小改动,不重构无关代码,不改公共路由行为(目前 `orders.controller.ts` 只有 `GET /api/orders`;**是否新增删除路由见 `<DECISIONS>`**)。

## 步骤
1. **先探索复述**:打开上述文件,确认 `Order` 结构、`db.orders` 现有方法、`orderItems` 关联方式,向我复述你对"无用旧订单"将如何定义。
2. 等我在 `<DECISIONS>` 里敲定**清理判定条件**与**硬删/软删**后再写代码。
3. 实现清理方法(含干跑模式 + 级联清理 `orderItems`),保持纯函数式、可单测。
4. 补最小测试:本仓 `package.json` 已含 `vitest` 但**当前无任何测试文件**,新建针对清理逻辑的测试。

## 验收标准
- 给定一组订单,清理方法**只删除符合既定条件**(状态 + 早于阈值)的订单,其它订单与其明细原样保留。
- 被删订单对应的 `orderItems` 同步删除,无孤儿明细残留。
- 干跑模式返回待删列表但不改动数组;执行模式返回实际删除条数。
- 新增的 vitest 测试覆盖:命中条件被删、未命中被保留、级联删除明细、边界(空库/无命中)四类;`npm test` 通过。
- `npx tsc --noEmit`(或本仓既有类型检查脚本)无新增报错。
</OPTIMIZED>

<SCORECARD>
{
  "dimensions": {
    "intent":             {"before": 2, "after": 4},
    "goal":               {"before": 1, "after": 4},
    "context_files":      {"before": 0, "after": 5},
    "scope":              {"before": 0, "after": 5},
    "constraints":        {"before": 0, "after": 4},
    "acceptance":         {"before": 0, "after": 4},
    "ambiguity_flagging": {"before": 0, "after": 5}
  }
}
</SCORECARD>

<CHANGES>
- **点明真实存储形态**:原文说"数据库",实查为 `src/server/db/client.ts` 的内存 mock(无 ORM/迁移/持久化),据此把任务从"删生产数据"校正为"实现清理能力",避免执行者误以为要连真库删数据。
- **注入真实符号**:写出 `Order`/`OrderItem` 接口、`status` 枚举四值、`createdAt` 为毫秒数、`db.orders` 仅有 `listByUser`/`findById`(无删除方法)、`orderItems` 经 `orderId` 关联——执行者无需再找。
- **补范围与保护区**:明确改 `db.orders`、可选改 `orders.service.ts`;明确不改枚举/现有签名/认证/checkout,且禁止顺手修 N+1。
- **补约束**:ESM `.ts` 后缀风格、不引依赖、时长阈值参数化、删除前干跑预览、级联清理明细防孤儿。
- **补验收**:命中/未命中/级联/边界四类测试 + `npm test` + 类型检查;并指出本仓当前**零测试文件**,需新建。
- **加风险护栏(按需裁剪版)**:因涉及不可逆删除,要求"先复述理解→等条件拍板→再写",并提供干跑模式;但因实为 fixture,未过度堆砌备份/灰度等重流程。
</CHANGES>

<DECISIONS>
- ⚠️ **"没用的旧订单"的判定条件**(只有你能定):按哪些 `status` 删?(如仅 `cancelled`?是否含长期未支付的 `pending`?`paid`/`shipped` 通常不该删)+ "旧"的时长阈值是多少(如 90 天 / 1 年)。我**暂定**:仅删 `status === "cancelled"` 且 `createdAt` 早于 90 天的订单——请确认或修改。
- ⚠️ **硬删 vs 软删**:当前 schema **无软删字段**(无 `deletedAt`/`isDeleted`)。硬删不可逆;若要可回溯需新增字段(动 `Order` 接口)。我**暂定硬删**,因这是 fixture——若你要软删请告知。
- ⚠️ **是否对外暴露删除入口**:目前订单只有 `GET /api/orders`。是否要加 HTTP 删除路由/定时任务,还是仅提供内部函数?我**暂定只提供内部函数 + 测试**,不加对外路由(加了会扩大爆炸半径并涉及鉴权)。

---

