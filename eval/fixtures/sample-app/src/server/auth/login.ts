/**
 * 登录流程:校验邮箱+口令,成功后签发会话。
 */
import { db } from "../db/client.ts";
import { verifyPassword } from "./password.ts";
import { createSession, type Session } from "./session.ts";

export interface LoginResult {
  ok: boolean;
  session?: Session;
  error?: string;
}

export function login(email: string, password: string): LoginResult {
  const user = db.users.findByEmail(email);
  if (!user) {
    return { ok: false, error: "邮箱或口令不正确" };
  }
  if (!verifyPassword(password, user.passwordHash)) {
    return { ok: false, error: "邮箱或口令不正确" };
  }
  const session = createSession(user.id);
  return { ok: true, session };
}
