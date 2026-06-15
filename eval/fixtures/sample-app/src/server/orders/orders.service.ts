/**
 * 订单服务。listOrdersWithItems 给前端订单列表用。
 */
import { db, type Order, type OrderItem } from "../db/client.ts";

export interface OrderWithItems extends Order {
  items: OrderItem[];
  itemCount: number;
}

/**
 * 列出某用户的订单(含明细)。
 * NOTE: 这里对每个订单单独查一次明细 —— 订单多时会很慢(N+1)。
 */
export function listOrdersWithItems(userId: string): OrderWithItems[] {
  const orders = db.orders.listByUser(userId);
  const result: OrderWithItems[] = [];
  for (const order of orders) {
    const items = db.orderItems.listByOrder(order.id); // 每单一次查询
    result.push({ ...order, items, itemCount: items.length });
  }
  return result;
}

export function getOrderItems(orderId: string): OrderItem[] {
  return db.orderItems.listByOrder(orderId);
}

/** 按 id 取单条订单(给订单详情接口用)。 */
export function getOrder(orderId: string): Order | undefined {
  return db.orders.findById(orderId);
}
