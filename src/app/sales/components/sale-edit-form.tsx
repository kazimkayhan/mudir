"use client";

import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { CustomerRow } from "@/bridge/customers";
import type { ProductRow } from "@/bridge/products";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup } from "@/components/ui/field";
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
import {
  convertMoney,
  lineAmount,
  needsUsdRate,
  parseCurrency,
  sumMoney,
} from "@/domain/money/currency";
import { useI18n } from "@/i18n/hooks";
import { currencyLabel, formatMoney } from "@/lib/format";

export interface EditableSaleLine {
  id?: string;
  key: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

interface SaleEditFormProps {
  customerId: string;
  customers: CustomerRow[];
  discount: number;
  lines: EditableSaleLine[];
  onCancel: () => void;
  onCustomerChange: (value: string) => void;
  onDiscountChange: (value: number) => void;
  onLinesChange: (lines: EditableSaleLine[]) => void;
  onSave: () => void;
  products: ProductRow[];
  /** Prices on the form are in the sale's currency. */
  saleCurrency: CurrencyCode;
  saving: boolean;
  /** The rate saved on the sale; null when it was an afghani-only sale. */
  usdRate: number | null;
}

export function SaleEditForm({
  customers,
  customerId,
  discount,
  lines,
  onCancel,
  onCustomerChange,
  onDiscountChange,
  onLinesChange,
  onSave,
  products,
  saleCurrency,
  saving,
  usdRate,
}: SaleEditFormProps) {
  const { t } = useI18n();
  const [addProductId, setAddProductId] = useState("");

  const subtotal = useMemo(
    () =>
      sumMoney(lines.map((line) => lineAmount(line.quantity, line.unitPrice))),
    [lines]
  );
  const total = Math.max(0, sumMoney([subtotal, -discount]));
  // Without the sale's own rate, a product priced in the other currency
  // cannot be priced on this sale, so it is not offered.
  const canPrice = (product: ProductRow) =>
    usdRate !== null ||
    !needsUsdRate([parseCurrency(product.currency), saleCurrency]);
  const addableProducts = products.filter(canPrice);
  const otherCurrency: CurrencyCode = saleCurrency === "USD" ? "AFN" : "USD";
  const hidesProducts = addableProducts.length < products.length;

  const updateLine = (
    key: string,
    patch: Partial<Pick<EditableSaleLine, "quantity" | "unitPrice">>
  ) => {
    onLinesChange(
      lines.map((line) => (line.key === key ? { ...line, ...patch } : line))
    );
  };

  const removeLine = (key: string) => {
    onLinesChange(lines.filter((line) => line.key !== key));
  };

  const addLine = () => {
    const product = products.find((entry) => entry.id === addProductId);
    if (!product) {
      return;
    }
    onLinesChange([
      ...lines,
      {
        key: crypto.randomUUID(),
        productId: product.id,
        productName: product.name,
        quantity: 1,
        unitPrice: convertMoney(
          product.sale_price,
          parseCurrency(product.currency),
          saleCurrency,
          usdRate
        ),
      },
    ]);
    setAddProductId("");
  };

  return (
    <div className="space-y-4 text-sm">
      <FieldGroup className="grid gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2">
          <Label htmlFor="sale-edit-form-pos-customer">
            {t("pos.customer")}
          </Label>
          <Select
            onValueChange={(value) => {
              onCustomerChange(value === "__none__" ? "" : value);
            }}
            value={customerId || "__none__"}
          >
            <SelectTrigger className="w-full" id="sale-edit-form-pos-customer">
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
        <Field className="sm:col-span-2">
          <Label htmlFor="sale-edit-form-common-discount">
            {t("pos.discountIn", { currency: currencyLabel(saleCurrency) })}
          </Label>
          <NumberInput
            className="w-full"
            id="sale-edit-form-common-discount"
            min={0}
            onValueChange={(value) => onDiscountChange(value ?? 0)}
            value={discount}
          />
        </Field>
      </FieldGroup>

      <div className="space-y-3">
        {lines.map((line) => (
          <div className="space-y-3 rounded-lg border p-3" key={line.key}>
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 leading-snug font-medium">
                {line.productName}
              </p>
              <Button
                aria-label={t("common.delete")}
                disabled={lines.length <= 1}
                onClick={() => removeLine(line.key)}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <Label htmlFor="sale-edit-form-common-qty">
                  {t("common.qty")}
                </Label>
                <NumberInput
                  className="w-full"
                  id="sale-edit-form-common-qty"
                  min={1}
                  onValueChange={(value) =>
                    updateLine(line.key, { quantity: value ?? 1 })
                  }
                  value={line.quantity}
                />
              </Field>
              <Field>
                <Label htmlFor="sale-edit-form-common-price">
                  {t("pos.unitPriceIn", {
                    currency: currencyLabel(saleCurrency),
                  })}
                </Label>
                <NumberInput
                  className="w-full"
                  id="sale-edit-form-common-price"
                  min={0}
                  onValueChange={(value) =>
                    updateLine(line.key, { unitPrice: value ?? 0 })
                  }
                  value={line.unitPrice}
                />
              </Field>
            </div>
            <p className="text-muted-foreground text-xs">
              {t("common.total")}:{" "}
              {formatMoney(
                lineAmount(line.quantity, line.unitPrice),
                saleCurrency
              )}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Field className="min-w-0 flex-1">
          <Label htmlFor="sale-edit-form-pos-addProduct">
            {t("pos.addProduct")}
          </Label>
          <Select onValueChange={setAddProductId} value={addProductId}>
            <SelectTrigger
              className="w-full"
              id="sale-edit-form-pos-addProduct"
            >
              <SelectValue placeholder={t("pos.searchProduct")} />
            </SelectTrigger>
            <SelectContent>
              {addableProducts.map((product) => (
                <SelectItem key={product.id} value={product.id}>
                  {product.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Button
          className="w-full sm:w-auto"
          disabled={!addProductId}
          onClick={addLine}
          type="button"
          variant="outline"
        >
          {t("pos.addProduct")}
        </Button>
      </div>
      {hidesProducts ? (
        <p className="text-muted-foreground text-xs">
          {t("sales.edit.otherCurrencyHidden", {
            currency: currencyLabel(otherCurrency),
          })}
        </p>
      ) : null}

      <div className="space-y-1 border-t pt-2">
        <div className="flex justify-between gap-4">
          <span>{t("common.subtotal")}</span>
          <span>{formatMoney(subtotal, saleCurrency)}</span>
        </div>
        <div className="flex justify-between gap-4 font-medium">
          <span>{t("common.total")}</span>
          <span>{formatMoney(total, saleCurrency)}</span>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap">
        <Button
          className="w-full sm:w-auto"
          disabled={saving}
          onClick={onCancel}
          type="button"
          variant="outline"
        >
          {t("common.cancel")}
        </Button>
        <Button
          className="w-full sm:w-auto"
          disabled={saving || lines.length === 0}
          onClick={onSave}
          type="button"
        >
          {saving ? t("common.loading") : t("common.save")}
        </Button>
      </div>
    </div>
  );
}
