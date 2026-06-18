/**
 * apply-bugs.ts — 把 9 枚隐蔽缺陷确定性地注入到真实大仓 Vendure 的克隆里,作召回实验的靶。
 *
 * 先克隆(浅克隆即可):
 *   git clone --depth 1 https://github.com/vendure-ecommerce/vendure eval/.cache/vendure
 * 再注入:
 *   node --experimental-strip-types eval/recall-real/apply-bugs.ts
 *
 * 每枚缺陷 = 一处**最小外科手术式**字符串替换(读真实代码核对过、且恰好命中 1 次)。
 * 幂等:已注入则跳过;find 命中数 ≠ 1 则报错(说明克隆版本漂移,需核对)。
 * 注入物在 .cache(gitignore),但本脚本 + ground-truth 已提交 → 实验可复现。
 */
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = join(ROOT, "eval", ".cache", "vendure");
const SVC = "packages/core/src/service";

type Bug = { id: string; file: string; find: string; replace: string; note: string };

const BUGS: Bug[] = [
  {
    id: "R1",
    file: `${SVC}/helpers/list-query-builder/list-query-builder.ts`,
    find: "options.take && options.take > takeLimit",
    replace: "options.take && options.take >= takeLimit",
    note: "off-by-one:take==takeLimit(合法的取满上限请求)现在被当成超限抛错",
  },
  {
    id: "R2",
    file: `${SVC}/helpers/order-modifier/order-modifier.ts`,
    find: "ri.adjustment += Math.abs(surcharge.priceWithTax);",
    replace: "ri.adjustment += surcharge.priceWithTax;",
    note: "负向 surcharge(应增加退款)去掉 Math.abs → 符号反了,退款调整算错",
  },
  {
    id: "R3",
    file: `${SVC}/services/payment.service.ts`,
    find: "filter(refund => refund.state !== 'Failed')",
    replace: "filter(refund => refund.state === 'Failed')",
    note: "已退款合计只统计 Failed 的退款 → 实际≈0 → 可对同一笔重复/超额退款",
  },
  {
    id: "R4",
    file: `${SVC}/services/stock-movement.service.ts`,
    find: "await this.eventBus.publish(new StockMovementEvent(ctx, [adjustment]));",
    replace: "this.eventBus.publish(new StockMovementEvent(ctx, [adjustment]));",
    note: "漏 await:库存调整事件 fire-and-forget,错误被吞、时序无保证",
  },
  {
    id: "R5",
    file: `${SVC}/services/payment.service.ts`,
    find: "if (cancelPaymentResult == null || cancelPaymentResult.success) {",
    replace: "if (cancelPaymentResult === undefined || cancelPaymentResult.success) {",
    note: "== null 改 === undefined:result 为 null 时落入 else 并解引用 null → 崩溃/错状态",
  },
  {
    id: "R6",
    file: `${SVC}/services/payment.service.ts`,
    find: "if (orderLine && 0 < orderLine.orderPlacedQuantity) {",
    replace: "if (orderLine && 0 <= orderLine.orderPlacedQuantity) {",
    note: "边界 < 改 <=:orderPlacedQuantity==0(从未下单的行)也被计入退款额",
  },
  {
    id: "R7",
    file: `${SVC}/services/order.service.ts`,
    find: "            order.state === 'ArrangingPayment' ||\n            order.state === 'PaymentAuthorized'",
    replace: "            order.state === 'ArrangingPayment'",
    note: "退款状态护栏删掉 PaymentAuthorized → 履约前(已授权未结算)即可退款",
  },
  {
    id: "R8",
    file: `${SVC}/services/payment.service.ts`,
    find: "} while (0 < refundOutstanding);",
    replace: "} while (0 <= refundOutstanding);",
    note: "循环条件 < 改 <=:refundOutstanding 恰好为 0 时永不退出 → 死循环",
  },
  {
    id: "R9",
    file: "packages/core/src/entity/promotion/promotion.entity.ts",
    find: "if (this.endsAt && this.endsAt < new Date()) {",
    replace: "if (this.endsAt && this.endsAt > new Date()) {",
    note: "促销过期判断反向:endsAt 在过去不再返回 false → 已过期促销仍生效",
  },
  // ── round 33 追加:散布到更多模块(配合"宽请求",测规模/覆盖 headroom)──
  {
    id: "R10",
    file: `${SVC}/services/stock-level.service.ts`,
    find: "stockOnHand: stockLevel.stockOnHand + change",
    replace: "stockOnHand: stockLevel.stockOnHand - change",
    note: "库存更新符号反了(+change→−change)→ 入库当出库,库存调整方向相反",
  },
  {
    id: "R11",
    file: `${SVC}/services/promotion.service.ts`,
    find: "if (promotion.perCustomerUsageLimit <= usageCount) {",
    replace: "if (promotion.perCustomerUsageLimit < usageCount) {",
    note: "每客户用券上限 off-by-one(<=→<)→ 恰好用满的客户还能多用一次",
  },
  {
    id: "R12",
    file: `${SVC}/helpers/active-order/active-order.service.ts`,
    find: "order = await strategy.createActiveOrder(ctx, strategyInput);",
    replace: "order = strategy.createActiveOrder(ctx, strategyInput);",
    note: "漏 await:createActiveOrder 的 Promise 被当成 Order → 后续解引用错乱",
  },
  {
    id: "R13",
    file: `${SVC}/helpers/order-calculator/order-calculator.ts`,
    find: "            if (order.subTotal !== totalBeforePromotions) {\n                // Finally, re-calculate taxes because the promotions may have\n                // altered the unit prices, which in turn will alter the tax payable.\n                await this.applyTaxes(ctx, order, activeTaxZone);\n            }",
    replace: "            // (promotions applied above)",
    note: "【语义/缺失】删掉'促销改价后重算税'的兜底 → 促销后仍用改价前税基,税额算错(需懂税/促销次序才看得出)",
  },
];

function main(): void {
  if (!existsSync(REPO)) {
    console.error("✗ 未找到克隆。先执行:\n  git clone --depth 1 https://github.com/vendure-ecommerce/vendure eval/.cache/vendure");
    process.exit(1);
  }
  let applied = 0, already = 0, failed = 0;
  for (const b of BUGS) {
    const fp = join(REPO, b.file);
    if (!existsSync(fp)) { failed++; console.error(`✗ ${b.id}: 文件不存在 ${b.file}`); continue; }
    let src = readFileSync(fp, "utf8");
    if (src.includes(b.replace) && !src.includes(b.find)) { already++; console.log(`= ${b.id} 已注入`); continue; }
    const count = src.split(b.find).length - 1;
    if (count !== 1) { failed++; console.error(`✗ ${b.id}: find 命中 ${count} 次(需恰好 1)— ${b.file}`); continue; }
    src = src.replace(b.find, b.replace);
    writeFileSync(fp, src);
    applied++; console.log(`✓ ${b.id} 注入 ${b.file.split("/").pop()} — ${b.note}`);
  }
  console.log(`\n注入 ${applied} · 已存在 ${already} · 失败 ${failed} / 共 ${BUGS.length}`);
  if (failed) process.exit(1);

  // ★ round 43 加固:删 .git 中和,防审查执行者跑 `git diff` 读出注入差异 = 读答案键
  // (round 41/42 在 express 上发现该泄漏后回填到本 Vendure harness;gen 在此前、仓干净时已完成)。
  const gitDir = join(REPO, ".git");
  if (existsSync(gitDir)) { rmSync(gitDir, { recursive: true, force: true }); console.log("✓ 已删除 vendure/.git(防执行者读 git diff 作弊)"); }
}

main();
