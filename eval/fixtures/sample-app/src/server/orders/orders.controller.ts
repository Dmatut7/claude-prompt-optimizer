/**
 * 订单路由。
 */
import { Router, type Response } from "express";
import { requireAuth, type AuthedRequest } from "../auth/middleware.ts";
import { listOrdersWithItems } from "./orders.service.ts";

export const ordersRouter = Router();

ordersRouter.get("/api/orders", requireAuth, (req: AuthedRequest, res: Response) => {
  const orders = listOrdersWithItems(req.userId!);
  res.json({ orders });
});
