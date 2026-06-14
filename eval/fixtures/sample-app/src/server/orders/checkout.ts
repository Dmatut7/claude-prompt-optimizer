/**
 * 下单结算。当前仅创建订单记录,**尚未接入任何支付渠道**。
 */
import { type Order } from "../db/client.ts";

export interface CheckoutInput {
  userId: string;
  items: { sku: string; qty: number; price: number }[];
}

export interface CheckoutResult {
  order: Order;
  paymentUrl?: string;
}

export function checkout(_input: CheckoutInput): CheckoutResult {
  // TODO: 接入支付(Stripe / 支付宝 / 微信支付?)—— 产品尚未拍板渠道
  throw new Error("payment not implemented");
}
