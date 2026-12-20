"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { completeOnboarding } from "@/bridge/settings";
import { upsertOwnerAccount } from "@/bridge/users";
import { AppLogo } from "@/components/app-logo";
import { RecoveryCodeCard } from "@/components/recovery-code-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/hooks";
import { translateError } from "@/lib/translate-error";

const STEPS = 2;

interface SetupForm {
  adminEmail: string;
  adminName: string;
  adminPassword: string;
  adminPasswordRepeat: string;
}

const initialForm: SetupForm = {
  adminEmail: "",
  adminName: "",
  adminPassword: "",
  adminPasswordRepeat: "",
};

/** Last screen of setup: the owner's recovery code, shown once. */
function SetupRecoveryStep({
  code,
  onDone,
}: {
  code: string;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [confirmed, setConfirmed] = useState(false);
  return (
    <div className="from-background via-background to-primary/5 flex min-h-svh flex-col bg-linear-to-br">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 px-6 py-10">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">{t("setup.recoveryTitle")}</h1>
          <p className="text-muted-foreground text-sm">
            {t("setup.recoveryDesc")}
          </p>
        </div>
        <div className="bg-card rounded-xl border p-6 shadow-sm">
          <RecoveryCodeCard
            code={code}
            confirmed={confirmed}
            onConfirmedChange={setConfirmed}
          />
        </div>
        <Button disabled={!confirmed} onClick={onDone} type="button">
          {t("auth.login")}
        </Button>
      </div>
    </div>
  );
}

export default function SetupPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<SetupForm>(initialForm);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  const patch = (partial: Partial<SetupForm>) => {
    setForm((f) => ({ ...f, ...partial }));
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      if (form.adminPassword.length < 8) {
        setError(t("validation.passwordMinLength"));
        return;
      }
      const emailCheck = z.string().email().safeParse(form.adminEmail.trim());
      if (!emailCheck.success) {
        setError(t("validation.emailInvalid"));
        return;
      }
      const owner = await upsertOwnerAccount({
        email: form.adminEmail,
        name: form.adminName,
        password: form.adminPassword,
      });
      await completeOnboarding();
      setRecoveryCode(owner.recoveryCode);
    } catch (e: unknown) {
      setError(translateError(t, e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (step === 1) {
      if (!(form.adminEmail && form.adminName && form.adminPassword)) {
        setError(t("setup.adminRequired"));
        return;
      }
      if (form.adminPassword.length < 8) {
        setError(t("validation.passwordMinLength"));
        return;
      }
      // There is no online account to recover a forgotten password from, so
      // catch typos here instead of locking the owner out of their own shop.
      if (form.adminPassword !== form.adminPasswordRepeat) {
        setError(t("validation.passwordMismatch"));
        return;
      }
      const emailCheck = z.string().email().safeParse(form.adminEmail.trim());
      if (!emailCheck.success) {
        setError(t("validation.emailInvalid"));
        return;
      }
    }
    setError(null);
    if (step < STEPS) {
      setStep((s) => s + 1);
    } else {
      finish().catch(() => undefined);
    }
  };

  const back = () => {
    setError(null);
    setStep((s) => Math.max(1, s - 1));
  };

  if (recoveryCode) {
    return (
      <SetupRecoveryStep
        code={recoveryCode}
        onDone={() => router.replace("/login?setup=done")}
      />
    );
  }

  let nextLabel = t("common.next");
  if (busy) {
    nextLabel = t("common.loading");
  } else if (step === STEPS) {
    nextLabel = t("setup.finish");
  }

  return (
    <div className="from-background via-background to-primary/5 flex min-h-svh flex-col bg-linear-to-br">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-10">
        <div className="mb-6 flex items-center gap-3">
          <AppLogo size={40} />
          <div>
            <p className="text-sm font-semibold">{t("app.name")}</p>
            <p className="text-muted-foreground text-xs">{t("app.tagline")}</p>
          </div>
        </div>
        <div className="mb-8">
          <div
            aria-label={t("setup.step", { current: step, total: STEPS })}
            aria-valuemax={STEPS}
            aria-valuemin={0}
            aria-valuenow={step}
            className="bg-muted mb-2 h-2 overflow-hidden rounded-full"
            role="progressbar"
          >
            <div
              className="bg-primary h-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{ width: `${(step / STEPS) * 100}%` }}
            />
          </div>
          <p className="text-muted-foreground text-sm">
            {t("setup.step", { current: step, total: STEPS })}
          </p>
          <h1 className="mt-1 text-2xl font-semibold">
            {step === 1 ? t("setup.step2Title") : t("setup.step3Title")}
          </h1>
          <p className="text-muted-foreground text-sm">
            {step === 1 ? t("setup.step2Desc") : t("setup.step3Desc")}
          </p>
          <p className="bg-muted/60 text-muted-foreground mt-2 rounded-md px-3 py-2 text-xs">
            {step === 1 ? t("setup.step2Hint") : t("setup.step3Hint")}
          </p>
        </div>

        {error ? (
          <Alert className="mb-4" variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="bg-card rounded-xl border p-6 shadow-sm">
          {step === 1 ? (
            <FieldGroup>
              <Field>
                <Label htmlFor="page-setup-adminName">
                  {t("setup.adminName")}
                </Label>
                <Input
                  id="page-setup-adminName"
                  onChange={(e) => patch({ adminName: e.target.value })}
                  value={form.adminName}
                />
              </Field>
              <Field>
                <Label htmlFor="page-auth-email">{t("auth.email")}</Label>
                <Input
                  autoComplete="email"
                  dir="ltr"
                  id="page-auth-email"
                  onChange={(e) => patch({ adminEmail: e.target.value })}
                  spellCheck={false}
                  type="email"
                  value={form.adminEmail}
                />
              </Field>
              <Field>
                <Label htmlFor="page-auth-password">{t("auth.password")}</Label>
                <Input
                  autoComplete="new-password"
                  id="page-auth-password"
                  onChange={(e) => patch({ adminPassword: e.target.value })}
                  type="password"
                  value={form.adminPassword}
                />
              </Field>
              <Field>
                <Label htmlFor="page-auth-password-repeat">
                  {t("setup.passwordRepeat")}
                </Label>
                <Input
                  autoComplete="new-password"
                  id="page-auth-password-repeat"
                  onChange={(e) =>
                    patch({ adminPasswordRepeat: e.target.value })
                  }
                  type="password"
                  value={form.adminPasswordRepeat}
                />
              </Field>
            </FieldGroup>
          ) : null}

          {step === 2 ? (
            <div className="space-y-2 text-sm">
              <p>
                <span className="text-muted-foreground">
                  {t("setup.adminName")}:{" "}
                </span>
                {form.adminName}
              </p>
              <p>
                <span className="text-muted-foreground">
                  {t("auth.email")}:{" "}
                </span>
                {form.adminEmail}
              </p>
              <p className="text-muted-foreground">
                {t("setup.readyDescLogin")}
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-6 flex justify-between">
          <Button
            data-icon="inline-start"
            disabled={step === 1 || busy}
            onClick={back}
            type="button"
            variant="outline"
          >
            <ChevronLeft aria-hidden />
            {t("common.back")}
          </Button>
          <Button
            data-icon="inline-end"
            disabled={busy}
            onClick={next}
            type="button"
          >
            {nextLabel}
            {step < STEPS ? <ChevronRight aria-hidden /> : null}
          </Button>
        </div>
      </div>
    </div>
  );
}
