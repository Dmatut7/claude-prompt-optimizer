/**
 * 订单路由。
 */
import { Router, type Response } from "express";
import { requireAuth, type AuthedRequest } from "../auth/middleware.ts";
import { listOrdersWithItems, getOrder } from "./orders.service.ts";

export const ordersRouter = Router();

ordersRouter.get("/api/orders", requireAuth, (req: AuthedRequest, res: Response) => {
  const orders = listOrdersWithItems(req.userId!);
  res.json({ orders });
});

ordersRouter.get("/api/orders/:id", requireAuth, (req: AuthedRequest, res: Response) => {
  const order = getOrder(req.params.id);
  if (!order) {
    res.status(404).json({ error: "订单不存在" });
    return;
  }
  res.json({ order });
});
