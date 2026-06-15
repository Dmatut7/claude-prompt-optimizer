import { type Order } from "../db/client.ts";

async function sendEmail(to: string, body: string): Promise<void> {
  // 假装发邮件(网络 IO)
  await new Promise((r) => setTimeout(r, 1));
  void to;
  void body;
}

/** 给一批订单发确认邮件,返回成功发送的数量。 */
export async function sendConfirmations(orders: Order[]): Promise<number> {
  let sent = 0;
  for (const o of orders) {
    sendEmail(o.userId, `订单 ${o.id} 已确认`);
    sent++;
  }
  return sent;
}
