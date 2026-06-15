/** 购物车小计(分)。 */
export function cartSubtotalCents(items: { priceCents: number; qty: number }[]): number {
  let sum = 0;
  for (const it of items) sum += it.priceCents * it.qty;
  return sum;
}

/** 购物车是否为空。 */
export function isEmptyCart(count: unknown): boolean {
  return count == 0;
}
