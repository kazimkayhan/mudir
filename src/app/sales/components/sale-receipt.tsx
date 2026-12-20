"use client";

import type { Receipt } from "@/app/sales/types";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { formatDate, formatMoney } from "@/lib/format";
import { afnToWordsFa, usdToWordsFa } from "@/lib/number-to-words-fa";

/** Short, readable receipt number taken from the sale id. */
export const receiptNumber = (saleId: string): string =>
  saleId.replaceAll("-", "").slice(0, 8).toUpperCase();

export interface ReceiptBodyProps {
  /** Shown in Dari only: total written out, as on Afghan paper receipts. */
  amountInWordsLabel?: string;
  balanceDueLabel?: string;
  changeLabel: string;
  discountLabel: string;
  paidLabel: string;
  /** e.g. "Dollar rate: 70.5 afghani"; shown when the sale used a rate. */
  rateLabel?: string;
  receipt: Receipt;
  subtotalLabel: string;
  /** Heading for the list of money handed over. */
  tenderedLabel?: string;
  thanksLabel: string;
  /** Top line of the receipt; Mudir has no store profile, so the app name. */
  title: string;
  totalLabel: string;
}

export function ReceiptBody({
  receipt,
  title,
  thanksLabel,
  subtotalLabel,
  discountLabel,
  totalLabel,
  paidLabel,
  changeLabel,
  balanceDueLabel,
  amountInWordsLabel,
  rateLabel,
  tenderedLabel,
}: ReceiptBodyProps) {
  const { currency } = receipt;
  const inWords = currency === "USD" ? usdToWordsFa : afnToWordsFa;
  const showTendered =
    tenderedLabel !== undefined &&
    receipt.payments.some((payment) => payment.currency !== currency);
  return (
    <div className="text-sm">
      <div className="font-semibold">{title}</div>
      <div className="mt-1 font-mono text-xs" dir="ltr">
        #{receiptNumber(receipt.saleId)}
      </div>
      {receipt.createdAt ? (
        <div className="text-muted-foreground text-xs">
          {formatDate(receipt.createdAt)}
        </div>
      ) : null}
      <Table className="mt-3 text-xs">
        <TableBody>
          {receipt.lines.map((line) => (
            <TableRow key={line.key}>
              <TableCell className="py-1 pe-2">{line.name}</TableCell>
              <TableCell className="py-1">{line.qty}×</TableCell>
              <TableCell className="py-1 text-end">
                {formatMoney(line.lineTotal, currency)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="border-border mt-2 border-t pt-2">
        <div className="flex justify-between">
          <span>{subtotalLabel}</span>
          <span>{formatMoney(receipt.subtotal, currency)}</span>
        </div>
        <div className="flex justify-between">
          <span>{discountLabel}</span>
          <span>{formatMoney(receipt.discount, currency)}</span>
        </div>
        <div className="flex justify-between font-medium">
          <span>{totalLabel}</span>
          <span>{formatMoney(receipt.total, currency)}</span>
        </div>
        {amountInWordsLabel ? (
          <div className="text-xs opacity-80">
            {amountInWordsLabel}: {inWords(receipt.total)}
          </div>
        ) : null}
        <div className="flex justify-between">
          <span>{paidLabel}</span>
          <span>{formatMoney(receipt.paid, currency)}</span>
        </div>
        {showTendered ? (
          <div className="text-xs opacity-80">
            {tenderedLabel}:{" "}
            {receipt.payments
              .map((payment) => formatMoney(payment.amount, payment.currency))
              .join(" + ")}
          </div>
        ) : null}
        {(receipt.balanceDue ?? 0) > 0 ? (
          <div className="flex justify-between font-medium">
            <span>{balanceDueLabel ?? paidLabel}</span>
            <span>{formatMoney(receipt.balanceDue ?? 0, currency)}</span>
          </div>
        ) : null}
        {receipt.change > 0 ? (
          <div className="flex justify-between">
            <span>{changeLabel}</span>
            <span>{formatMoney(receipt.changeAfn, "AFN")}</span>
          </div>
        ) : null}
        {rateLabel && receipt.usdRate ? (
          <div className="text-xs opacity-80">{rateLabel}</div>
        ) : null}
      </div>
      <div className="mt-3 text-center text-xs opacity-80">{thanksLabel}</div>
    </div>
  );
}
