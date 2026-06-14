/**
 * 口令哈希工具。纯函数、无副作用 —— 适合作为"写测试"的目标。
 * 注意:这里用 Node 内置 scrypt 做演示;生产可换 argon2/bcrypt。
 */
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";

const KEYLEN = 64;

/** 生成 `salt:hash` 形式的口令哈希。 */
export function hashPassword(plain: string): string {
  if (!plain) throw new Error("password must not be empty");
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(plain, salt, KEYLEN).toString("hex");
  return `${salt}:${hash}`;
}

/** 校验明文口令是否匹配 `salt:hash`。常数时间比较,防时序攻击。 */
export function verifyPassword(plain: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(plain, salt, KEYLEN);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}
