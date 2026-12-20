export const PAYMENT_METHODS = ["cash", "installment"] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
