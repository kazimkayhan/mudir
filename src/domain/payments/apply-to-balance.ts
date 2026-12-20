import { sumMoney } from "@/domain/money/currency";

/**
 * How much of a payment (already converted to the debt's currency) settles
 * the balance. A payment above the balance by no more than the conversion
 * rounding (one cent of the payment currency) settles it exactly; anything
 * more is refused, because the app has no place to keep a customer's or
 * supplier's credit.
 */
export const applyToBalance = (
  convertedAmount: number,
  balance: number,
  roundingTolerance: number
): number => {
  if (convertedAmount <= 0) {
    throw new Error("validation.amountPositive");
  }
  const excess = sumMoney([convertedAmount, -balance]);
  if (excess <= 0) {
    return convertedAmount;
  }
  if (excess <= roundingTolerance) {
    return balance;
  }
  throw new Error("validation.paymentExceedsBalance");
};
