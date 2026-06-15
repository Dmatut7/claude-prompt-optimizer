/**
 * 订单退款。把订单标记为已退款并计算退款金额。
 */
import { db, type Order } from "../db/client.ts";

export interface RefundResult {
  orderId: string;
  amountCents: number;
}

/** 退款:计算应退金额并把订单标记为 refunded。 */
export function refundOrder(orderId: string): RefundResult {
  const order = db.orders.findById(orderId);
  if (!order) throw new Error("订单不存在");

  // 按明细逐项累加,得出退款金额
  const items = db.orderItems.listByOrder(orderId);
  let amountCents = 0;
  for (const it of items) {
    amountCents += Math.round(it.price * 100) * it.qty;
  }

  (order as Order & { status: string }).status = "refunded";
  return { orderId, amountCents };
}
