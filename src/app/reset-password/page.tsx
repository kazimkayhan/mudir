"use client";

import { CheckCircle2, KeyRound } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { resetOwnerPassword } from "@/bridge/users";
import { RecoveryCodeCard } from "@/components/recovery-code-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetOwnerPasswordSchema } from "@/domain/auth/schemas";
import { clearLoginLockout } from "@/domain/auth/session";
import type { TranslationKey } from "@/i18n";
import { useI18n } from "@/i18n/hooks";
import { translateError } from "@/lib/translate-error";

/**
 * Forgotten owner password. Offline, so no email link: the owner types the
 * recovery code from setup, picks a new password and gets a fresh code.
 */
export default function ResetPasswordPage() {
  const { t } = useI18n();
  const codeId = useId();
  const codeHintId = useId();
  const passwordId = useId();
  const confirmId = useId();
  const showId = useId();

  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{
    email: string;
    recoveryCode: string;
  } | null>(null);
  const [codeSaved, setCodeSaved] = useState(false);

  const submit = async () => {
    setError(null);
    const parsed = resetOwnerPasswordSchema.safeParse({
      confirmPassword,
      newPassword,
      recoveryCode,
    });
    if (!parsed.success) {
      setError(t(parsed.error.issues[0]?.message as TranslationKey));
      return;
    }
    setBusy(true);
    try {
      const result = await resetOwnerPassword(parsed.data);
      clearLoginLockout();
      setDone(result);
    } catch (e: unknown) {
      setError(translateError(t, e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  const passwordType = showPassword ? "text" : "password";

  return (
    <div className="from-background via-background to-primary/5 flex min-h-svh flex-col items-center justify-center bg-linear-to-br p-6">
      <div className="bg-card w-full max-w-md space-y-5 rounded-xl border p-6 shadow-sm">
        {done === null ? (
          <>
            <div className="space-y-2 text-center">
              <KeyRound aria-hidden className="text-primary mx-auto size-10" />
              <h1 className="text-xl font-semibold">{t("auth.reset.title")}</h1>
              <p className="text-muted-foreground text-sm">
                {t("auth.reset.intro")}
              </p>
            </div>

            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit().catch(() => undefined);
              }}
            >
              <Field>
                <Label htmlFor={codeId}>{t("auth.reset.codeLabel")}</Label>
                <Input
                  aria-describedby={codeHintId}
                  autoCapitalize="characters"
                  autoComplete="off"
                  className="font-mono tracking-wider"
                  dir="ltr"
                  id={codeId}
                  name="recoveryCode"
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  spellCheck={false}
                  translate="no"
                  value={recoveryCode}
                />
                <p className="text-muted-foreground text-xs" id={codeHintId}>
                  {t("auth.reset.codeHint")}
                </p>
              </Field>
              <Field>
                <Label htmlFor={passwordId}>
                  {t("auth.reset.newPassword")}
                </Label>
                <Input
                  autoComplete="new-password"
                  id={passwordId}
                  name="newPassword"
                  onChange={(e) => setNewPassword(e.target.value)}
                  type={passwordType}
                  value={newPassword}
                />
              </Field>
              <Field>
                <Label htmlFor={confirmId}>
                  {t("auth.reset.confirmPassword")}
                </Label>
                <Input
                  autoComplete="new-password"
                  id={confirmId}
                  name="confirmPassword"
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  type={passwordType}
                  value={confirmPassword}
                />
              </Field>
              <div className="flex items-center gap-2.5">
                <Checkbox
                  checked={showPassword}
                  id={showId}
                  onCheckedChange={(checked) =>
                    setShowPassword(checked === true)
                  }
                />
                <Label className="cursor-pointer font-normal" htmlFor={showId}>
                  {t("auth.showPassword")}
                </Label>
              </div>
              <Button className="w-full" disabled={busy} type="submit">
                {busy ? t("common.loading") : t("auth.reset.submit")}
              </Button>
            </form>
          </>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2 text-center" role="status">
              <CheckCircle2
                aria-hidden
                className="mx-auto size-10 text-emerald-600"
              />
              <h1 className="text-xl font-semibold">
                {t("auth.reset.doneTitle")}
              </h1>
              {done.email ? (
                <p className="text-sm">
                  {t("auth.reset.doneEmail")}{" "}
                  <span className="font-medium" dir="ltr">
                    {done.email}
                  </span>
                </p>
              ) : null}
            </div>
            <p className="text-sm">{t("auth.reset.doneNewCode")}</p>
            <RecoveryCodeCard
              code={done.recoveryCode}
              confirmed={codeSaved}
              onConfirmedChange={setCodeSaved}
            />
          </div>
        )}

        {done === null || codeSaved ? (
          <Button
            asChild
            className="w-full"
            variant={done === null ? "ghost" : "default"}
          >
            <Link href="/login">{t("auth.reset.backToLogin")}</Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
