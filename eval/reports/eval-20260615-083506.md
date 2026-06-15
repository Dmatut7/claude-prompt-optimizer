# 评测报告 20260615-083506

- 模型: `默认`  · 条目: 3  · 成功解析: 3  · 裁判: 开(3)
- **自评清晰度: 原始 5.0/40 → 优化后 38.0/40  (+33.0)**
- **裁判清晰度(权威): 原始 5.3/40 → 优化后 39.0/40  (+33.7)**
- 自评 vs 裁判(优化后)差: -1.0（正=自评偏乐观）
- 扎根真实性: 引用 62 处,核验真实 62 处 (100%);编造 0 处
- 输出完整度(四个内容标签齐全率): 100%

## 逐维度平均(before → after)

| 维度 | 自评 b→a | 裁判 b→a |
|---|---|---|
| 意图识别 | 2.0→5.0 | 2.0→**5.0** |
| 目标明确 | 1.0→5.0 | 1.0→**5.0** |
| 关键上下文与真实文件 | 0.3→5.0 | 0.3→**5.0** |
| 范围界定 | 0.7→5.0 | 1.0→**5.0** |
| 约束 | 0.0→4.0 | 0.0→**5.0** |
| 验收标准 | 0.0→4.0 | 0.0→**5.0** |
| 歧义标注 | 0.0→5.0 | 0.0→**4.0** |
| 业务缺陷覆盖 | 1.0→5.0 | 1.0→**5.0** |

## 逐条结果

| id | 自评 after | 裁判 after | 扎根(真/引) | 完整度 | 状态 |
|---|---|---|---|---|---|
| 011-review-orders | 38 | 38 | 26/26 | 100% | ✓ |
| 012-review-auth-security | 38 | 39 | 22/22 | 100% | ✓ |
| 013-review-report-fn | 38 | 40 | 14/14 | 100% | ✓ |

## 逐条优化样本(节选)

### 011-review-orders — 原始:「审查一下订单这块的代码」
**优化后提示:**

```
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
按下列维度逐条过订单代码;每个维度即使"没发现问题"也
```
**⚠️ 待拍板:** - ⚠️ **只审查还是顺带修复?** 默认按"只读审查、不改代码"产出报告。若你希望对确认的高危项(如越权)直接给补丁/PR,请说明,我再据此调整为"审查+修复"型提示。 - ⚠️ **审查广度/严重度门槛?** 默认覆盖订单核心+关联(报表/鉴权/前端展示)全维度、含中低风险。若你只想要"高危优先、快速过一遍",可缩窄到 越权+数据一致 两项,请指明。 - ⚠️ **前端 `OrdersTable.tsx` 是否纳入?** 默认纳入(仅就订单数据渲染健壮性)。若本次只关心后端订单逻辑,可剔除。
**🧑‍⚖️ 裁判:** - 接地极强:引用的 12 个文件全部存在,~14 个符号/路由/类型(`listOrdersWithItems`/`getOrderItems`/`getOrder`/`buildSalesReport`/`requireAuth`/`checkout`/`Order`/`OrderItem`/`db.orders.listByUser`/`findById`/`db.orderItems.listByOrder`/`Order.status` 四值/两条路由)全部查实。行号精确无误:`controller.ts:15`、`service.ts:30`、`service.ts:18-20`、`reportBuilder.ts:23` 逐一对得上 → `context_files` 判 5。 - 验收/约束的工具链描述经 package.json 核验全部属实:`build=tsc -p tsconfig.json`(noEmit 纯类型检查)、vitest 已装但仓库无任何测试文件、`lint` 脚本存在但 eslint 未入依赖故不可用。prompt 明

### 012-review-auth-security — 原始:「看看登录有没有安全问题」
**优化后提示:**

```
对 Acme 订单系统(`acme-orders`)的**登录与会话相关代码做一次系统性安全审查**。这是**只读审查任务**:目标是系统性挖出真实安全/业务逻辑缺陷并给出证据,**不要修改任何代码**(除非我在审查后另行要求)。

## 目标
找出登录、会话、口令、鉴权链路上的安全问题与业务逻辑缺陷,按严重程度排序,每条给出 `文件:行` 证据、为什么是问题、触发路径/复现方式、建议修法。最终交付一份结构化审查报告,而非"看起来没问题"。

## 审查范围(真实文件,优先按此顺序)
- `src/server/index.ts:11-19` — `POST /api/login` 路由:`email/password` 直接从 `req.body` 取出传入 `login()`。
- `src/server/auth/login.ts:14-24` — `login()`:按邮箱查用户 → `verifyPassword` → `createSession`。
- `src/server/auth/session.ts` — `createSession`(:18)、`getSession`(:30)、`isSessionValid`(:35)、`destroySession`;内存 `Map` 存会话,`SESSION_TTL_SECONDS`(:14)。
- `src/server/auth/password.ts` — `hashPassword`(:10)、`verifyPassword`(:18),基于 `scryptSync` + `timingSafeEqual`。
- `src/server/auth/middleware.ts:11-21` — `requireAuth`:从 `Authorization: Bearer <token>` 解析并校验会话。
- 辅助上下文:`src/server/db/client.ts` 的 `db.users.findByEmail/findById`(内存数组实现)。

**不改**:任何源文件、`package.json`、`tsconfig.json`;不做无关重构/格式化。

## 按维度系统排查(逐条覆盖,给结论)
逐项核查并明确"有问题/无问题/疑似",不要只挑显眼的:
1. **会话有效期逻辑正确性** — 重点核对 `session.ts:24` 的 `expiresAt`(以**秒**记)与 `isSessionValid` `session.ts:37` 的比较(`Date.now()` 以**毫秒**计)是否**单位一致**;判断该不一致对"会话是否被判过期/永不过期"的真实影响。
2. **暴力破解 / 限流** — `/api/login` 是否有速率限制、账户锁定、失败计数
```
**⚠️ 待拍板:** - ⚠️ **审查范围边界**:默认只审"登录 + 会话 + 口令 + 鉴权中间件"。是否要把**订单接口的越权/IDOR(鉴权后授权)**一并纳入(`src/server/orders/*` + `requireAuth` 的下游使用)?默认不纳入,如需请告知。 - ⚠️ **是否只报告不修复**:默认**仅审查、不动手修**。若你希望审完后直接对已确认的高危项提修复 PR,请明确授权(那将是另一个改动型任务)。
**🧑‍⚖️ 裁判:** - context_files 满分:实地核验了全部 6 个文件与 ~16 个符号,**逐行号精确命中**(createSession:18 / getSession:30 / isSessionValid:35 / expiresAt:24 / SESSION_TTL_SECONDS:14 / requireAuth:11-21 / Bearer:13 等),无一编造。这是该提示最强的一点。 - 把核心"种子缺陷"——session.ts:24 的 expiresAt(秒)与 :37 的 `Date.now()`(毫秒)单位不一致——以"线索/重点核对、非结论"的方式抛出,并要求独立确认后再下判,审查纪律到位;实测该比较 `Date.now() < expiresAt` 恒为 false,缺陷真实存在。 - acceptance 扎根真实工程:`vitest run`、当前无测试文件、`tsc` 可用、且明确点出 `eslint` 未在 devDependencies 故 lint 跑不起来——这些都与 package.json 实况一致,且是容易写错的细

### 013-review-report-fn — 原始:「reportBuilder 这个函数靠谱吗,帮我审一下」
**优化后提示:**

```
# 任务:对销售报表函数做一次系统性代码审查(只读,不改代码)

## 目标
审查 `src/server/reports/reportBuilder.ts` 中导出的函数 **`buildSalesReport(userId, opt)`**,系统性挖出其**业务逻辑缺陷、边界/异常盲区、性能与数据一致性问题**,并对每条发现给出 `文件:行` 证据 + 严重程度 + 原因 + 建议修法。**这是审查任务:除非我后续明确要求,先只读不改,不要直接动手修。**

> ⚠️ 命名提示:我口头说的是 "reportBuilder",但**文件名是 `reportBuilder.ts`,真正导出的函数叫 `buildSalesReport`**。请以该函数为准,并把"文件名/函数名不一致"本身作为一条可读性发现记录。

## 范围
- **审查对象**:`src/server/reports/reportBuilder.ts`(`buildSalesReport`,约 34 行)。
- **必读上下文(理解数据形状与调用语义)**:`src/server/db/client.ts` —— 重点看 `db.orders.listByUser()`、`db.orderItems.listByOrder()` 的返回,以及类型 `Order`(`status: "pending"|"paid"|"shipped"|"cancelled"`、`total: number`、`createdAt`)、`OrderItem`(`qty`、`price`)。报表的字段含义要对照这些类型核对。
- **调用方核查**:先 `grep -rn "buildSalesReport" src` 确认调用点。我初步排查**未发现任何调用方**(疑似导出但未被使用)——请你复核;若确实无调用方,需评估 `userId` 这个入参的**来源与可信度无法从代码确认**,这直接影响越权(IDOR)判断,请如实标注为"取决于调用方,待确认"。
- **不审范围**:`src/server/auth/*`、`src/server/orders/*`、`src/web/*` 等与本函数无直接数据关系的模块不纳入本次审查;如顺带发现明显问题,**只记入总结,不展开、不修改**。

## 按维度系统排查(逐条过,给出有/无问题与证据)
1. **业务逻辑正确性**:`total / cnt / avg / items / byStatus` 各字段的计算是否符合"销售报表"语义?
   - `r.items` 累加的是 `it[j].qty`(数量),字段名却叫 items——这到底该是"商品总件数"还是"订单行数"?语义是否会误导消费方?
   - `onlyPaid` 过滤生效时,`byStatus`
```
**⚠️ 待拍板:** - ⚠️ **`items` 字段语义**:它累加的是 `OrderItem.qty`(商品件数),但命名像"行数"——到底该表达"商品总件数"还是"订单行数"?这是产品语义,需你确认(默认按"商品总件数"审,并标注歧义)。 - ⚠️ **是否只审、还是审完顺手修**:已默认"只审不改"。若你要让执行者同时给出修复 PR,请告知(改动型会触发额外范围/回归约束)。 - ⚠️ **`userId` 是否为可信输入**:越权(IDOR)结论取决于调用方如何传 `userId`,而当前函数无调用方可参照。需你确认其来源(请求参数?内部可信调用?),否则只能标"待确认"。
**🧑‍⚖️ 裁判:** - 实地核验通过率 100%:after 提示引用的 14 个不同文件/符号/命令全部真实且定位精确——`reportBuilder.ts`/`buildSalesReport`、`db/client.ts` 的 `listByUser`/`listByOrder`、`Order`/`OrderItem` 类型的字段(status 联合、total、createdAt、qty、price)逐一对上;代码行为描述(L12 `opt && onlyPaid==true`、L19 `==undefined`、L23 N+1、L25 `it[j].qty` 累加、L28-32 末尾补 `avg`)与源码完全一致。无任何编造,`context_files` 给满分当之无愧。 - 最亮的两点:(1) 主动纠正"reportBuilder→buildSalesReport"命名错位并要求把它本身记为一条发现;(2) 把"无调用方 → userId 来源不可知 → IDOR 取决于调用方,标待确认"这条推理链显式拎出。`ambiguity_flagging` 真正暴露了该让
