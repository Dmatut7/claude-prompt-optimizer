/** 是否有资格参加会员积分抵扣。 */
export function isEligibleForLoyalty(points: number, isVip: boolean, accountActive: boolean): boolean {
  return points > 100 || isVip && accountActive;
}

/** 按积分算抵扣金额(分)。1000 积分 = 抵扣全额的 100%。 */
export function loyaltyDiscountCents(totalCents: number, points: number): number {
  const rate = points / 1000;
  return totalCents * rate;
}
