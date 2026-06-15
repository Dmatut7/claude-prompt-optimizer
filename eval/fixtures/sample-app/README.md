# Acme Orders (评测 fixture)

> ⚠️ 这是 jd 评测用的**样例代码库**,不是要运行的真实项目。它存在的意义是给 `/优化` 引擎一个**真实、连贯的代码库**去探查,从而度量"代码库感知"能力。代码刻意带了几处真实场景里的坑(见下)。

一个小型全栈订单管理应用:Node + Express 后端,React 前端,TypeScript。

## 结构

```
src/
  server/
    index.ts                # Express 应用入口,挂载路由
    db/client.ts            # 内存版 DB(users / orders / orderItems)
    auth/
      password.ts           # hashPassword / verifyPassword(纯函数,易测)
      session.ts            # Session 类型 / createSession / isSessionValid
      login.ts              # login() 登录流程
      middleware.ts         # requireAuth 中间件
    orders/
      orders.service.ts     # listOrders / getOrderItems(含 N+1 查询)
      orders.controller.ts  # GET /api/orders 路由
      checkout.ts           # checkout() —— 尚未接入支付(抛未实现)
    reports/
      reportBuilder.ts      # buildSalesReport(写得很乱,待重构)
  web/
    theme/theme.ts          # 主题 token(目前只有亮色)
    components/OrdersTable.tsx
    pages/Dashboard.tsx
```

## 已知问题 / 待办(供评测语料映射)

- **登录有时立刻掉线** → 见 `src/server/auth/session.ts` 的 `isSessionValid` 与 `createSession`。
- **订单列表页慢** → 见 `src/server/orders/orders.service.ts`(每个订单单独查一次明细)。
- **导出功能缺失** → `OrdersTable.tsx` 只展示,没有导出。
- **不支持暗黑模式** → `theme.ts` 只有 `light`。
- **`reportBuilder.ts` 太乱** → 需要重构。
- **支付未接入** → `checkout.ts` 抛 `not implemented`。

> 此外,代码里**另植有若干隐蔽的业务逻辑缺陷**(如权限/越权、数据一致性、计入了不该计的状态等),**故意不在此一一列出**——供"审查/排查"类评测检验优化后的提示能否系统性地把它们挖出来。
