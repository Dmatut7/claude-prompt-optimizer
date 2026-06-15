/**
 * 库存预留。内存版,供下单时扣减库存用。
 */
const stock: Record<string, number> = {};

export function setStock(sku: string, qty: number): void {
  stock[sku] = qty;
}

export function getStock(sku: string): number {
  return stock[sku] ?? 0;
}

/** 预留 qty 件 sku;库存足够则扣减并返回 true,否则 false。 */
export function reserve(sku: string, qty: number): boolean {
  const available = stock[sku] ?? 0;
  if (available >= qty) {
    stock[sku] = available - qty;
    return true;
  }
  return false;
}

/** 归还库存(取消/退款时)。 */
export function release(sku: string, qty: number): void {
  stock[sku] = (stock[sku] ?? 0) + qty;
}
