/**
 * requireAuth:从 Authorization: Bearer <token> 解析会话并校验。
 */
import type { Request, Response, NextFunction } from "express";
import { getSession, isSessionValid } from "./session.ts";

export interface AuthedRequest extends Request {
  userId?: string;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.header("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  const session = token ? getSession(token) : undefined;
  if (!session || !isSessionValid(session)) {
    res.status(401).json({ error: "未登录或会话已过期" });
    return;
  }
  req.userId = session.userId;
  next();
}
