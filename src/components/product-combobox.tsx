"use client";

import type { ProductRow } from "@/bridge/products";
import { SearchableSelect } from "@/components/searchable-select";
import { useTranslations } from "@/i18n/hooks";
import { formatNumber } from "@/lib/format";

interface ProductComboboxProps {
  allowNone?: boolean;
  disabled?: boolean;
  id?: string;
  onValueChange: (productId: string) => void;
  placeholder?: string;
  products: ProductRow[];
  showStock?: boolean;
  triggerClassName?: string;
  value: string;
}

/** Product picker with a search box (name or description). */
export function ProductCombobox({
  allowNone = false,
  disabled = false,
  id,
  onValueChange,
  placeholder,
  products,
  showStock = false,
  triggerClassName,
  value,
}: ProductComboboxProps) {
  const t = useTranslations();
  const options = products.map((product) => {
    const stock = showStock
      ? `${t("products.onHand")} ${formatNumber(product.on_hand_qty)}`
      : "";
    const hint = [stock, product.description].filter(Boolean).join(" · ");
    return {
      hint: hint || undefined,
      // Searchable though not shown. Ids are left out on purpose: their hex
      // digits would match unrelated searches like "07".
      keywords: [
        product.description,
        product.model_number,
        product.country_of_origin,
        product.hs_code,
        product.specs_json,
      ].filter((text): text is string => Boolean(text)),
      label: product.name,
      value: product.id,
    };
  });

  return (
    <SearchableSelect
      className={triggerClassName}
      disabled={disabled}
      id={id}
      noneLabel={allowNone ? t("common.none") : undefined}
      onValueChange={onValueChange}
      options={options}
      placeholder={placeholder ?? t("products.search")}
      searchPlaceholder={t("products.search")}
      value={value}
    />
  );
}
