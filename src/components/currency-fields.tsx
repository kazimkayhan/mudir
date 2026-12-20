"use client";

import { useEffect, useId, useState } from "react";
import { getLastUsdRate } from "@/bridge/exchange-rate";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CurrencyCode } from "@/domain/money/currency";
import { CURRENCIES, parseCurrency } from "@/domain/money/currency";
import { useI18n } from "@/i18n/hooks";
import { parseNumberInput } from "@/lib/number-input";

const RATE_FORMAT = new Intl.NumberFormat("fa-AF", {
  maximumFractionDigits: 4,
});

export const formatUsdRate = (rate: number): string => RATE_FORMAT.format(rate);

/** Compact AFN / USD dropdown, e.g. on a payment row. */
export function CurrencySelect({
  className,
  id,
  label,
  onValueChange,
  value,
}: {
  className?: string;
  id?: string;
  /** Accessible name when there is no visible label. */
  label?: string;
  onValueChange: (value: CurrencyCode) => void;
  value: CurrencyCode;
}) {
  const { t } = useI18n();
  return (
    <Select
      onValueChange={(next) => onValueChange(parseCurrency(next))}
      value={value}
    >
      <SelectTrigger aria-label={label} className={className} id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {CURRENCIES.map((currency) => (
          <SelectItem key={currency} value={currency}>
            {t(`currency.${currency}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Two big buttons, for the one currency choice that matters on a form. */
export function CurrencyToggle({
  disabled,
  label,
  onValueChange,
  value,
}: {
  disabled?: boolean;
  label: string;
  onValueChange: (value: CurrencyCode) => void;
  value: CurrencyCode;
}) {
  const { t } = useI18n();
  return (
    <fieldset className="flex gap-2" disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      {CURRENCIES.map((currency) => (
        <Button
          aria-pressed={value === currency}
          className="flex-1"
          key={currency}
          onClick={() => onValueChange(currency)}
          type="button"
          variant={value === currency ? "default" : "outline"}
        >
          {t(`currency.${currency}`)}
        </Button>
      ))}
    </fieldset>
  );
}

/**
 * "1 dollar = ? afghani" for this one transaction. Starts empty on purpose
 * (rates move daily); the last rate used is offered as a one-click fill.
 */
export function UsdRateField({
  onValueChange,
  value,
}: {
  onValueChange: (value: number | null) => void;
  value: number | null;
}) {
  const { t } = useI18n();
  const id = useId();
  const hintId = `${id}-hint`;
  const [text, setText] = useState(value === null ? "" : String(value));
  const [lastRate, setLastRate] = useState<number | null>(null);

  useEffect(() => {
    getLastUsdRate()
      .then(setLastRate)
      .catch(() => setLastRate(null));
  }, []);

  // Follow resets from the parent (e.g. after a sale is saved).
  useEffect(() => {
    if (value === null) {
      setText("");
    }
  }, [value]);

  const fill = (rate: number) => {
    setText(String(rate));
    onValueChange(rate);
  };

  return (
    <Field>
      <Label htmlFor={id}>{t("currency.usdRate")}</Label>
      <Input
        aria-describedby={hintId}
        aria-invalid={value === null}
        autoComplete="off"
        dir="ltr"
        id={id}
        inputMode="decimal"
        min={0}
        name="usdRate"
        onChange={(event) => {
          setText(event.target.value);
          const parsed = parseNumberInput(event.target.value);
          onValueChange(parsed > 0 ? parsed : null);
        }}
        placeholder="70"
        step="any"
        type="number"
        value={text}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs" id={hintId}>
          {t("currency.usdRateHint")}
        </p>
        {lastRate !== null && value !== lastRate ? (
          <Button
            className="h-auto px-0 text-xs"
            onClick={() => fill(lastRate)}
            size="sm"
            type="button"
            variant="link"
          >
            {t("currency.useLastRate", { rate: formatUsdRate(lastRate) })}
          </Button>
        ) : null}
      </div>
    </Field>
  );
}

/**
 * Currency of a supplier's bill plus, when dollars are involved, the day's
 * rate. The currency is locked once lines exist, because their costs are
 * typed in it.
 */
export function BillCurrencyFields({
  locked,
  needsRate,
  onCurrencyChange,
  onRateChange,
  rate,
  value,
}: {
  locked: boolean;
  needsRate: boolean;
  onCurrencyChange: (value: CurrencyCode) => void;
  onRateChange: (value: number | null) => void;
  rate: number | null;
  value: CurrencyCode;
}) {
  const { t } = useI18n();
  return (
    <>
      <Field>
        {/* biome-ignore lint/a11y/noLabelWithoutControl: labels the currency button group below */}
        <Label>{t("purchases.currency")}</Label>
        <CurrencyToggle
          disabled={locked}
          label={t("purchases.currency")}
          onValueChange={onCurrencyChange}
          value={value}
        />
        <p className="text-muted-foreground text-xs">
          {locked ? t("purchases.currencyLocked") : t("purchases.currencyHint")}
        </p>
      </Field>
      {needsRate ? (
        <UsdRateField onValueChange={onRateChange} value={rate} />
      ) : null}
    </>
  );
}

/** Which currency a debt is paid in and, when it differs, the rate. */
export function PaymentCurrencyFields({
  currency,
  needsRate,
  onCurrencyChange,
  onRateChange,
  rate,
}: {
  currency: CurrencyCode;
  needsRate: boolean;
  onCurrencyChange: (value: CurrencyCode) => void;
  onRateChange: (value: number | null) => void;
  rate: number | null;
}) {
  const { t } = useI18n();
  return (
    <>
      <Field>
        {/* biome-ignore lint/a11y/noLabelWithoutControl: labels the currency button group below */}
        <Label>{t("payments.payCurrency")}</Label>
        <CurrencyToggle
          label={t("payments.payCurrency")}
          onValueChange={onCurrencyChange}
          value={currency}
        />
      </Field>
      {needsRate ? (
        <UsdRateField onValueChange={onRateChange} value={rate} />
      ) : null}
    </>
  );
}

/** "Dollar rate: N afghani" for a saved transaction; nothing when it had no rate. */
export function SavedRateNote({
  className,
  rate,
}: {
  className?: string;
  rate: number | null | undefined;
}) {
  const { t } = useI18n();
  if (!rate) {
    return null;
  }
  return (
    <p className={className}>
      {t("currency.rateUsed", { rate: formatUsdRate(rate) })}
    </p>
  );
}
