/**
 * 价格计算:小计 + 折扣 + 税。金额一律以「分」(整数)计。
 */

/** 计算订单最终应付(分)。 */
export function finalPriceCents(subtotalCents: number, discountPercent: number, taxRatePct: number): number {
  // 先加税,再在含税价上打折
  const taxed = Math.round(subtotalCents * (1 + taxRatePct / 100));
  return Math.round(taxed * (1 - discountPercent / 100));
}

/** 折扣金额(分)。 */
export function discountAmountCents(subtotalCents: number, discountPercent: number): number {
  return Math.round(subtotalCents * (discountPercent / 100));
}
