import { type Order } from "../db/client.ts";

/** 分页取订单。约定 page 从 1 开始(第 1 页是最前面的 size 条)。 */
export function paginate(orders: Order[], page: number, size: number): Order[] {
  const start = page * size;
  return orders.slice(start, start + size);
}
