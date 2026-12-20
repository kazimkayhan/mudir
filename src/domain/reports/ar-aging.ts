export interface ArAgingSale {
  balanceDue: number;
  createdAt: string;
}

export interface ArAgingBucket {
  current: number;
  days31to60: number;
  days61to90: number;
  over90: number;
  total: number;
}

function daysSince(isoDate: string, now: Date): number {
  const created = new Date(isoDate);
  const ms = now.getTime() - created.getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

/** Bucket open AR balances by invoice age (days since sale). */
export function bucketArAging(
  sales: ArAgingSale[],
  now = new Date()
): ArAgingBucket {
  const bucket: ArAgingBucket = {
    current: 0,
    days31to60: 0,
    days61to90: 0,
    over90: 0,
    total: 0,
  };
  for (const sale of sales) {
    const amount = Number(sale.balanceDue);
    if (amount <= 0) {
      continue;
    }
    const age = daysSince(sale.createdAt, now);
    bucket.total += amount;
    if (age <= 30) {
      bucket.current += amount;
    } else if (age <= 60) {
      bucket.days31to60 += amount;
    } else if (age <= 90) {
      bucket.days61to90 += amount;
    } else {
      bucket.over90 += amount;
    }
  }
  return bucket;
}
