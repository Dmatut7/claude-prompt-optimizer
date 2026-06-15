import { type Order } from "../db/client.ts";

/** 取下单时间落在 [startMs, endMs] 区间内的订单(createdAt 为 Unix 毫秒)。 */
export function ordersInRange(orders: Order[], startMs: number, endMs: number): Order[] {
  return orders.filter((o) => o.createdAt > startMs && o.createdAt < endMs);
}

/** 两个时间戳是否为同一天。 */
export function isSameDay(a: number, b: number): boolean {
  return new Date(a).getDate() === new Date(b).getDate();
}
