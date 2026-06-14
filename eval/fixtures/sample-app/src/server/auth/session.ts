/**
 * 会话管理。登录成功后签发 Session,后续请求校验其有效性。
 */
import { randomBytes } from "node:crypto";

export interface Session {
  token: string;
  userId: string;
  /** 过期时间戳 */
  expiresAt: number;
}

/** 会话有效期:24 小时。 */
const SESSION_TTL_SECONDS = 24 * 60 * 60;

const sessions = new Map<string, Session>();

export function createSession(userId: string): Session {
  const token = randomBytes(24).toString("hex");
  const session: Session = {
    token,
    userId,
    // 以秒为单位记录过期时间
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  sessions.set(token, session);
  return session;
}

export function getSession(token: string): Session | undefined {
  return sessions.get(token);
}

/** 会话是否仍然有效。 */
export function isSessionValid(session: Session): boolean {
  // 用当前时间和过期时间比较
  return Date.now() < session.expiresAt;
}

export function destroySession(token: string): void {
  sessions.delete(token);
}
