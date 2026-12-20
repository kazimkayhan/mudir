"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PaymentMethod } from "@/domain/payments/methods";
import { PAYMENT_METHODS } from "@/domain/payments/methods";
import { useI18n } from "@/i18n/hooks";

interface PaymentMethodSelectProps {
  className?: string;
  id?: string;
  onValueChange: (value: PaymentMethod) => void;
  value: string;
}

export function PaymentMethodSelect({
  className,
  id,
  onValueChange,
  value,
}: PaymentMethodSelectProps) {
  const { t } = useI18n();

  return (
    <Select onValueChange={onValueChange} value={value}>
      <SelectTrigger className={className} id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PAYMENT_METHODS.map((method) => (
          <SelectItem key={method} value={method}>
            {t(`payments.method.${method}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
