"use client";

import { KeyRound } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { hasRecoveryCode, renewRecoveryCode } from "@/bridge/users";
import { RecoveryCodeCard } from "@/components/recovery-code-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getStoredSession } from "@/domain/auth/session";
import { useI18n } from "@/i18n/hooks";
import { translateError } from "@/lib/translate-error";

/** Lets the signed-in user make a new recovery code (and see if one exists). */
export function SettingsRecoveryCodeSection() {
  const { t } = useI18n();
  const passwordId = useId();
  const userId = getStoredSession()?.id ?? "";

  const [hasCode, setHasCode] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (!userId) {
      return;
    }
    hasRecoveryCode(userId)
      .then(setHasCode)
      .catch(() => setHasCode(null));
  }, [userId]);

  if (newCode) {
    return (
      <div className="max-w-md space-y-4">
        <p className="text-sm" role="status">
          {t("settings.recoveryCodeDone")}
        </p>
        <RecoveryCodeCard
          code={newCode}
          confirmed={confirmed}
          onConfirmedChange={setConfirmed}
        />
        <Button
          disabled={!confirmed}
          onClick={() => {
            setNewCode(null);
            setConfirmed(false);
          }}
          type="button"
        >
          {t("common.close")}
        </Button>
      </div>
    );
  }

  const create = async () => {
    setError(null);
    setBusy(true);
    try {
      const code = await renewRecoveryCode({ password, userId });
      setPassword("");
      setHasCode(true);
      setNewCode(code);
    } catch (e: unknown) {
      setError(translateError(t, e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  const statusText =
    hasCode === false
      ? t("settings.recoveryCodeMissing")
      : t("settings.recoveryCodeExists");

  return (
    <form
      className="max-w-md space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        create().catch(() => undefined);
      }}
    >
      {hasCode === null ? null : (
        <p
          className={
            hasCode
              ? "text-muted-foreground text-sm"
              : "text-sm font-medium text-amber-700 dark:text-amber-300"
          }
        >
          {statusText}
        </p>
      )}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Field>
        <Label htmlFor={passwordId}>{t("settings.recoveryCodePassword")}</Label>
        <Input
          autoComplete="current-password"
          id={passwordId}
          name="currentPassword"
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          value={password}
        />
      </Field>
      <Button
        data-icon="inline-start"
        disabled={busy || !password}
        type="submit"
      >
        <KeyRound aria-hidden />
        {busy ? t("common.loading") : t("settings.recoveryCodeCreate")}
      </Button>
    </form>
  );
}
