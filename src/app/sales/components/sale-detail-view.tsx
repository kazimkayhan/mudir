"use client";

import type { listSalePayments } from "@/bridge/sale-payments";
import type { SaleDetail } from "@/bridge/sales";
import { formatUsdRate } from "@/components/currency-fields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { lineAmount, parseCurrency } from "@/domain/money/currency";
import type { TranslationKey } from "@/i18n";
import { currencyLabel, formatDate, formatMoney } from "@/lib/format";
import { isMudirDesktop } from "@/lib/runtime";
import {
  getSaleAmounts,
  paymentMethodLabelKey,
  saleDisplayStatusKey,
} from "@/lib/sale-display";

interface SaleDetailViewProps {
  balanceDue: number;
  detail: SaleDetail;
  onSubmitPayment: () => void;
  payAmountId: string;
  payDateId: string;
  paymentAmount: number;
  paymentBusy: boolean;
  paymentDate: string;
  paymentError: string | null;
  payments: Awaited<ReturnType<typeof listSalePayments>>;
  setPaymentAmount: (value: number) => void;
  setPaymentDate: (value: string) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

export function SaleDetailView({
  balanceDue,
  detail,
  onSubmitPayment,
  payAmountId,
  payDateId,
  paymentAmount,
  paymentBusy,
  paymentDate,
  paymentError,
  payments,
  setPaymentAmount,
  setPaymentDate,
  t,
}: SaleDetailViewProps) {
  const saleAmounts = getSaleAmounts(detail.sale);
  const saleCurrency = parseCurrency(detail.sale.currency_code);
  const isReturned = Boolean(detail.sale.returned_at);

  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="font-mono text-xs">{detail.sale.id}</p>
          <p className="text-muted-foreground text-xs">
            {formatDate(detail.sale.created_at)}
          </p>
        </div>
        <Badge variant="secondary">
          {t(saleDisplayStatusKey(saleAmounts.displayStatus))}
        </Badge>
      </div>

      <div className="text-muted-foreground grid gap-1">
        <p>
          {t("pos.customer")}:{" "}
          <span className="text-foreground">
            {detail.sale.customer_name ?? "—"}
          </span>
        </p>
        <p>
          {t("sales.history.channel")}:{" "}
          <span className="text-foreground">
            {detail.sale.channel === "online"
              ? t("sales.channel.online")
              : t("sales.channel.inStore")}
          </span>
        </p>
        {detail.sale.usd_rate ? (
          <p>
            {t("currency.rateUsed", {
              rate: formatUsdRate(detail.sale.usd_rate),
            })}
          </p>
        ) : null}
      </div>

      <div className="-mx-1 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("pos.pickProduct")}</TableHead>
              <TableHead>{t("common.qty")}</TableHead>
              <TableHead>
                {t("pos.unitPriceIn", {
                  currency: currencyLabel(saleCurrency),
                })}
              </TableHead>
              <TableHead className="text-end">{t("common.total")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {detail.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>{item.product_name ?? item.product_id}</TableCell>
                <TableCell>{item.quantity}</TableCell>
                <TableCell>
                  {formatMoney(item.unit_price, saleCurrency)}
                  {parseCurrency(item.price_currency) ===
                  saleCurrency ? null : (
                    <div className="text-muted-foreground text-xs">
                      {t("pos.listPrice", {
                        price: formatMoney(
                          item.original_unit_price,
                          parseCurrency(item.price_currency)
                        ),
                      })}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-end">
                  {formatMoney(
                    lineAmount(item.quantity, item.unit_price),
                    saleCurrency
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-1 border-t pt-2">
        <div className="flex justify-between">
          <span>{t("common.subtotal")}</span>
          <span>{formatMoney(detail.sale.subtotal, saleCurrency)}</span>
        </div>
        {detail.sale.discount_amount > 0 ? (
          <div className="flex justify-between">
            <span>{t("common.discount")}</span>
            <span>
              -{formatMoney(detail.sale.discount_amount, saleCurrency)}
            </span>
          </div>
        ) : null}
        {detail.sale.tax_amount > 0 ? (
          <div className="flex justify-between">
            <span>{t("common.tax")}</span>
            <span>{formatMoney(detail.sale.tax_amount, saleCurrency)}</span>
          </div>
        ) : null}
        <div className="flex justify-between font-medium">
          <span>{t("pos.saleTotal")}</span>
          <span>{formatMoney(detail.sale.total_amount, saleCurrency)}</span>
        </div>
        <div className="flex justify-between">
          <span>{t("pos.appliedAmount")}</span>
          <span>{formatMoney(saleAmounts.appliedAmount, saleCurrency)}</span>
        </div>
        {detail.sale.change_amount > 0 ? (
          <div className="flex justify-between">
            <span>{t("pos.changeAmount")}</span>
            <span>{formatMoney(detail.sale.change_amount, saleCurrency)}</span>
          </div>
        ) : null}
        {balanceDue > 0 ? (
          <div className="flex justify-between text-amber-600">
            <span>{t("pos.balanceDue")}</span>
            <span>{formatMoney(balanceDue, saleCurrency)}</span>
          </div>
        ) : null}
      </div>

      {payments.length > 0 ? (
        <div className="space-y-2">
          <p className="font-medium">{t("payments.paymentHistory")}</p>
          <ul className="divide-border divide-y rounded-md border">
            {payments.map((payment) => (
              <li
                className="flex items-center justify-between gap-2 px-3 py-2"
                key={payment.id}
              >
                <div className="min-w-0">
                  <p>{formatDate(payment.created_at)}</p>
                  <p className="text-muted-foreground text-xs">
                    {t(paymentMethodLabelKey(payment.method))}
                  </p>
                </div>
                <span>
                  {formatMoney(
                    payment.amount,
                    parseCurrency(payment.currency_code)
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {balanceDue > 0 && !isReturned ? (
        <div className="space-y-3 rounded-md border p-3">
          <p className="font-medium">{t("pos.collectPayment")}</p>
          {paymentError ? (
            <Alert variant="destructive">
              <AlertDescription>{paymentError}</AlertDescription>
            </Alert>
          ) : null}
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <Field>
              <Label htmlFor={payAmountId}>
                {t("payments.paymentAmountIn", {
                  currency: currencyLabel(saleCurrency),
                })}
              </Label>
              <NumberInput
                id={payAmountId}
                max={balanceDue}
                min={0}
                onValueChange={(value) => setPaymentAmount(value ?? 0)}
                value={paymentAmount}
              />
            </Field>
            <Field>
              <Label htmlFor={payDateId}>{t("payments.paymentDate")}</Label>
              <Input
                id={payDateId}
                onChange={(event) => setPaymentDate(event.target.value)}
                type="date"
                value={paymentDate}
              />
            </Field>
          </FieldGroup>
          <Button
            disabled={
              paymentBusy ||
              paymentAmount <= 0 ||
              paymentAmount > balanceDue ||
              !isMudirDesktop()
            }
            onClick={onSubmitPayment}
            type="button"
          >
            {paymentBusy ? t("common.loading") : t("pos.collectPayment")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
