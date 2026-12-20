"use client";

import { Check, Copy, ShieldAlert } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/hooks";

interface RecoveryCodeCardProps {
  code: string;
  confirmed: boolean;
  onConfirmedChange: (confirmed: boolean) => void;
}

/** Shows a new recovery code once and asks the owner to confirm they wrote it down. */
export function RecoveryCodeCard({
  code,
  confirmed,
  onConfirmedChange,
}: RecoveryCodeCardProps) {
  const { t } = useI18n();
  const confirmId = useId();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-muted/50 space-y-3 rounded-lg border p-4 text-center">
        <p className="text-muted-foreground text-xs">
          {t("recoveryCode.label")}
        </p>
        <p
          className="font-mono text-2xl font-semibold tracking-wider select-all"
          dir="ltr"
          translate="no"
        >
          {code}
        </p>
        <Button
          data-icon="inline-start"
          onClick={() => {
            copy().catch(() => undefined);
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? t("recoveryCode.copied") : t("recoveryCode.copy")}
        </Button>
      </div>
      <p className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t("recoveryCode.writeDown")}
      </p>
      <div className="flex items-center gap-2.5">
        <Checkbox
          checked={confirmed}
          id={confirmId}
          onCheckedChange={(checked) => onConfirmedChange(checked === true)}
        />
        <Label className="cursor-pointer font-normal" htmlFor={confirmId}>
          {t("recoveryCode.confirm")}
        </Label>
      </div>
    </div>
  );
}
