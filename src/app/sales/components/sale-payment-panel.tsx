"use client";

import { Check, Plus } from "lucide-react";
import type { SaleValidationInput } from "@/app/sales/hooks/use-sale-keyboard";
import { isSaleCompletionBlocked } from "@/app/sales/hooks/use-sale-keyboard";
import type { PaymentRow } from "@/app/sales/types";
import type { CustomerRow } from "@/bridge/customers";
import {
  CurrencySelect,
  CurrencyToggle,
  UsdRateField,
} from "@/components/currency-fields";
import { PaymentMethodSelect } from "@/components/payment-method-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CurrencyCode } from "@/domain/money/currency";
import { convertMoney } from "@/domain/money/currency";
import type { PaymentCapContext } from "@/domain/sales/checkout-payment";
import {
  capAllCheckoutPayments,
  capCheckoutPaymentAmount,
  checkoutAllowsOverpay,
  maxCheckoutPaymentForRow,
} from "@/domain/sales/checkout-payment";
import type { SaleMoney } from "@/domain/sales/sale-money";
import { useI18n } from "@/i18n/hooks";
import { currencyLabel, formatMoney } from "@/lib/format";
import { isMudirDesktop } from "@/lib/runtime";

interface SalePaymentPanelProps {
  capContext: PaymentCapContext;
  cartLength: number;
  customerId: string;
  customers: CustomerRow[];
  discount: number;
  ids: {
    customer: string;
    discount: string;
  };
  isSubmitting: boolean;
  money: SaleMoney;
  needsRate: boolean;
  onComplete: () => void;
  onCustomerChange: (value: string) => void;
  onDiscountChange: (value: number) => void;
  onFillRemaining: () => void;
  onSaleCurrencyChange: (value: CurrencyCode) => void;
  onUsdRateChange: (value: number | null) => void;
  paymentRows: PaymentRow[];
  saleCurrency: CurrencyCode;
  setPaymentRows: React.Dispatch<React.SetStateAction<PaymentRow[]>>;
  usdRate: number | null;
  validation: SaleValidationInput;
}

const otherCurrency = (currency: CurrencyCode): CurrencyCode =>
  currency === "AFN" ? "USD" : "AFN";

/** "≈ 2,957 افغانی" under a total, when the rate is known. */
function Equivalent({
  amount,
  currency,
  usdRate,
}: {
  amount: number;
  currency: CurrencyCode;
  usdRate: number | null;
}) {
  const { t } = useI18n();
  if (!usdRate || amount <= 0) {
    return null;
  }
  const target = otherCurrency(currency);
  return (
    <div className="text-muted-foreground text-xs">
      {t("currency.equivalent", {
        amount: formatMoney(
          convertMoney(amount, currency, target, usdRate),
          target
        ),
      })}
    </div>
  );
}

function SaleTotals({
  allowOverpay,
  money,
  saleCurrency,
  usdRate,
}: {
  allowOverpay: boolean;
  money: SaleMoney;
  saleCurrency: CurrencyCode;
  usdRate: number | null;
}) {
  const { t } = useI18n();
  if (money.rateMissing) {
    return (
      <p className="mt-4 text-sm text-amber-600" role="status">
        {t("validation.exchangeRateRequired")}
      </p>
    );
  }
  const showChange = money.change > 0;
  return (
    <>
      <dl className="mt-4 space-y-1 text-sm tabular-nums">
        <div className="flex justify-between">
          <dt>{t("common.subtotal")}</dt>
          <dd>{formatMoney(money.subtotal, saleCurrency)}</dd>
        </div>
        <div className="flex justify-between text-base">
          <dt className="font-medium">{t("common.total")}</dt>
          <dd className="text-end">
            <span className="font-semibold">
              {formatMoney(money.total, saleCurrency)}
            </span>
            <Equivalent
              amount={money.total}
              currency={saleCurrency}
              usdRate={usdRate}
            />
          </dd>
        </div>
        <div className="flex justify-between">
          <dt>{t("pos.paidTotal")}</dt>
          <dd>{formatMoney(money.applied, saleCurrency)}</dd>
        </div>
        {showChange ? (
          <div className="text-primary flex justify-between">
            <dt>{t("pos.changeInAfn")}</dt>
            <dd className="font-semibold">
              {formatMoney(money.changeAfn, "AFN")}
            </dd>
          </div>
        ) : null}
        {money.balanceDue > 0 ? (
          <div className="flex justify-between text-amber-600">
            <dt>{t("pos.balanceDue")}</dt>
            <dd>{formatMoney(money.balanceDue, saleCurrency)}</dd>
          </div>
        ) : null}
      </dl>
      {allowOverpay && showChange ? (
        <p className="text-muted-foreground text-xs">
          {t("pos.checkoutChangeHint")}
        </p>
      ) : null}
    </>
  );
}

export function SalePaymentPanel({
  capContext,
  cartLength,
  customerId,
  customers,
  discount,
  ids,
  isSubmitting,
  money,
  needsRate,
  onComplete,
  onCustomerChange,
  onDiscountChange,
  onFillRemaining,
  onSaleCurrencyChange,
  onUsdRateChange,
  paymentRows,
  saleCurrency,
  setPaymentRows,
  usdRate,
  validation,
}: SalePaymentPanelProps) {
  const { t } = useI18n();
  const balanceDue = money.rateMissing ? 0 : money.balanceDue;
  const isPartialSale = balanceDue > 0;
  const { allowOverpay } = capContext;
  // Hints about paying in two currencies only once the cashier does that.
  const mixedPayment = paymentRows.some((row) => row.currency !== saleCurrency);

  const capRows = (rows: PaymentRow[]): PaymentRow[] =>
    capAllCheckoutPayments({
      ...capContext,
      allowOverpay: checkoutAllowsOverpay(customerId, rows),
      paymentRows: rows,
    });

  const updatePaymentAmount = (rowKey: string, amount: number) => {
    setPaymentRows((rows) =>
      rows.map((current) =>
        current.key === rowKey
          ? {
              ...current,
              amount: capCheckoutPaymentAmount(amount, rowKey, {
                ...capContext,
                paymentRows: rows,
              }),
            }
          : current
      )
    );
  };

  const updatePaymentRow = (rowKey: string, patch: Partial<PaymentRow>) => {
    setPaymentRows((rows) =>
      capRows(
        rows.map((current) =>
          current.key === rowKey ? { ...current, ...patch } : current
        )
      )
    );
  };

  return (
    <Card className="lg:sticky lg:top-6 lg:self-start">
      <CardHeader>
        <CardTitle>{t("pos.totals")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3">
          <Field>
            <Label htmlFor={ids.customer}>{t("pos.customer")}</Label>
            <Select
              onValueChange={(value) => {
                onCustomerChange(value === "__none__" ? "" : value);
              }}
              value={customerId || "__none__"}
            >
              <SelectTrigger id={ids.customer}>
                <SelectValue placeholder={t("common.none")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">{t("common.none")}</SelectItem>
                {customers.map((customer) => (
                  <SelectItem key={customer.id} value={customer.id}>
                    {customer.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: labels the currency button group below */}
            <Label>{t("pos.saleCurrency")}</Label>
            <CurrencyToggle
              label={t("pos.saleCurrency")}
              onValueChange={onSaleCurrencyChange}
              value={saleCurrency}
            />
            {customerId ? (
              <p className="text-muted-foreground text-xs">
                {t("pos.saleCurrencyHint")}
              </p>
            ) : null}
          </Field>

          {needsRate ? (
            <UsdRateField onValueChange={onUsdRateChange} value={usdRate} />
          ) : null}

          <Field>
            <Label htmlFor={ids.discount}>
              {t("pos.discountIn", { currency: currencyLabel(saleCurrency) })}
            </Label>
            <NumberInput
              id={ids.discount}
              onValueChange={onDiscountChange}
              step="any"
              value={discount}
            />
          </Field>

          <Field>
            <div className="flex items-center justify-between">
              {/* biome-ignore lint/a11y/noLabelWithoutControl: labels a group of controls or a Radix group heading, not a single control */}
              <Label>{t("pos.payments")}</Label>
              {isPartialSale ? (
                <Button
                  className="h-auto px-0"
                  onClick={onFillRemaining}
                  size="sm"
                  type="button"
                  variant="link"
                >
                  {t("sales.checkout.fillRemaining")}
                </Button>
              ) : null}
            </div>
            {mixedPayment ? (
              <p className="text-muted-foreground mb-2 text-xs">
                {t("pos.paymentCurrencyHint")}
              </p>
            ) : null}
            <div className="space-y-2">
              {paymentRows.map((row) => (
                <div
                  className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
                  key={row.key}
                >
                  {isPartialSale ? (
                    <PaymentMethodSelect
                      className="w-full sm:w-32"
                      onValueChange={(method) =>
                        updatePaymentRow(row.key, { method })
                      }
                      value={row.method}
                    />
                  ) : null}
                  <CurrencySelect
                    className="w-full sm:w-24"
                    label={t("currency.label")}
                    onValueChange={(currency) =>
                      updatePaymentRow(row.key, { currency })
                    }
                    value={row.currency}
                  />
                  <NumberInput
                    aria-label={t("pos.paymentAmountIn", {
                      currency: currencyLabel(row.currency),
                    })}
                    className="w-full sm:w-32"
                    max={maxCheckoutPaymentForRow(row.key, capContext)}
                    min={0}
                    onValueChange={(amount) => {
                      updatePaymentAmount(row.key, amount);
                    }}
                    step="any"
                    value={row.amount}
                  />
                  {paymentRows.length > 1 ? (
                    <Button
                      className="text-destructive h-auto px-0 sm:self-center"
                      onClick={() =>
                        setPaymentRows((rows) =>
                          rows.filter((current) => current.key !== row.key)
                        )
                      }
                      size="sm"
                      type="button"
                      variant="link"
                    >
                      {t("common.delete")}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
            <Button
              className="mt-2"
              data-icon="inline-start"
              onClick={() =>
                setPaymentRows((rows) =>
                  capRows([
                    ...rows,
                    {
                      amount: 0,
                      currency: otherCurrency(saleCurrency),
                      key: crypto.randomUUID(),
                      method: "cash",
                    },
                  ])
                )
              }
              size="sm"
              type="button"
              variant="outline"
            >
              <Plus aria-hidden />
              {t("pos.addPaymentIn", {
                currency: currencyLabel(otherCurrency(saleCurrency)),
              })}
            </Button>
          </Field>
        </div>

        <SaleTotals
          allowOverpay={allowOverpay}
          money={money}
          saleCurrency={saleCurrency}
          usdRate={usdRate}
        />

        {balanceDue > 0 && !customerId ? (
          <p className="text-sm text-amber-600" role="alert">
            {t("validation.customerRequiredForPartial")}
          </p>
        ) : null}

        <Button
          className="mt-4 w-full"
          data-icon="inline-start"
          disabled={
            isSubmitting ||
            cartLength === 0 ||
            isSaleCompletionBlocked(validation) ||
            !isMudirDesktop()
          }
          onClick={onComplete}
          type="button"
        >
          <Check aria-hidden />
          {isSubmitting ? t("common.loading") : t("pos.complete")}
        </Button>
      </CardContent>
    </Card>
  );
}
