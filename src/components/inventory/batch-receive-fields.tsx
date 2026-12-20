"use client";

import type { ProductRow } from "@/bridge/products";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/hooks";

export interface SerialSlot {
  id: string;
  value: string;
}

export interface ReceiveLineMeta {
  expiryDate?: string;
  lotNumber?: string;
  serialSlots: SerialSlot[];
}

interface BatchReceiveFieldsProps {
  meta: ReceiveLineMeta;
  onChange: (meta: ReceiveLineMeta) => void;
  product: ProductRow;
}

export function BatchReceiveFields({
  meta,
  onChange,
  product,
}: BatchReceiveFieldsProps) {
  const { t } = useI18n();
  const mode = product.tracking_mode;

  if (mode === "none") {
    return null;
  }

  if (mode === "serial") {
    return (
      <div className="bg-muted/30 space-y-2 rounded-md border p-3">
        <p className="text-xs font-medium">{t("inventory.serialNumbers")}</p>
        {meta.serialSlots.map((slot, index) => (
          <Field key={slot.id}>
            <Label htmlFor="batch-receive-fields-inventory-serial">{`${t("inventory.serial")} ${index + 1}`}</Label>
            <Input
              id="batch-receive-fields-inventory-serial"
              onChange={(e) => {
                const serialSlots = meta.serialSlots.map((entry) =>
                  entry.id === slot.id
                    ? { ...entry, value: e.target.value }
                    : entry
                );
                onChange({ ...meta, serialSlots });
              }}
              value={slot.value}
            />
          </Field>
        ))}
      </div>
    );
  }

  return (
    <div className="bg-muted/30 space-y-2 rounded-md border p-3">
      <Field>
        <Label htmlFor="batch-receive-fields-inventory-lotNumber">
          {t("inventory.lotNumber")}
        </Label>
        <Input
          id="batch-receive-fields-inventory-lotNumber"
          onChange={(e) => onChange({ ...meta, lotNumber: e.target.value })}
          value={meta.lotNumber ?? ""}
        />
      </Field>
      {mode === "lot_expiry" ? (
        <Field>
          <Label htmlFor="batch-receive-fields-inventory-expiryDate">
            {t("inventory.expiryDate")}
          </Label>
          <Input
            id="batch-receive-fields-inventory-expiryDate"
            onChange={(e) => onChange({ ...meta, expiryDate: e.target.value })}
            type="date"
            value={meta.expiryDate ?? ""}
          />
        </Field>
      ) : null}
    </div>
  );
}
