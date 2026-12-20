"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { loginSession, verifyCredentials } from "@/bridge/users";
import { AppLogo } from "@/components/app-logo";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { loginSchema } from "@/domain/auth/schemas";
import {
  clearLoginLockout,
  isLoginLocked,
  recordFailedLogin,
} from "@/domain/auth/session";
import { useI18n } from "@/i18n/hooks";
import { routeLiteral } from "@/lib/route";
import { translateError } from "@/lib/translate-error";

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const setupDone = searchParams.get("setup") === "done";
  const emailId = useId();
  const passwordId = useId();
  const rememberId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After a wrong password or a lockout, point straight to the reset page.
  const [showResetHint, setShowResetHint] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (isLoginLocked()) {
      setError(t("auth.lockedOut"));
      setShowResetHint(true);
      return;
    }
    setBusy(true);
    setError(null);
    setShowResetHint(false);
    const parsed = loginSchema.safeParse({ email, password, remember });
    if (!parsed.success) {
      setError(t(parsed.error.issues[0]?.message as never));
      setBusy(false);
      return;
    }
    try {
      const user = await verifyCredentials(
        parsed.data.email,
        parsed.data.password
      );
      if (!user) {
        recordFailedLogin();
        setError(t("auth.invalidCredentials"));
        setShowResetHint(true);
        return;
      }
      clearLoginLockout();
      loginSession(user, parsed.data.remember ?? false);
      router.replace("/dashboard");
    } catch (e: unknown) {
      setError(translateError(t, e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="from-background via-background to-primary/5 relative flex min-h-svh flex-col items-center justify-center bg-linear-to-br p-6">
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <AppLogo size={96} />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {t("app.name")}
            </h1>
            <p className="text-muted-foreground text-sm">
              {t("auth.loginSubtitle")}
            </p>
          </div>
        </div>

        <div className="bg-card rounded-xl border p-6 shadow-sm">
          {setupDone ? (
            <Alert className="mb-4">
              <AlertDescription>{t("auth.setupCompleteHint")}</AlertDescription>
            </Alert>
          ) : null}
          {error ? (
            <Alert className="mb-4" variant="destructive">
              <AlertDescription>
                <p>{error}</p>
                {showResetHint ? (
                  <Link
                    className="font-medium underline underline-offset-4"
                    href={routeLiteral("/reset-password")}
                  >
                    {t("auth.forgotPasswordAction")}
                  </Link>
                ) : null}
              </AlertDescription>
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
              <Label htmlFor={emailId}>{t("auth.email")}</Label>
              <Input
                autoComplete="email"
                dir="ltr"
                id={emailId}
                onChange={(e) => setEmail(e.target.value)}
                spellCheck={false}
                type="email"
                value={email}
              />
            </Field>
            <Field>
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={passwordId}>{t("auth.password")}</Label>
                <Link
                  className="text-primary text-sm underline-offset-4 hover:underline"
                  href={routeLiteral("/reset-password")}
                >
                  {t("auth.forgotPassword")}
                </Link>
              </div>
              <InputGroup>
                <InputGroupInput
                  autoComplete="current-password"
                  id={passwordId}
                  onChange={(e) => setPassword(e.target.value)}
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    aria-label={
                      showPassword
                        ? t("auth.hidePassword")
                        : t("auth.showPassword")
                    }
                    onClick={() => setShowPassword((v) => !v)}
                    size="icon-xs"
                    type="button"
                  >
                    {showPassword ? (
                      <EyeOff aria-hidden className="size-4" />
                    ) : (
                      <Eye aria-hidden className="size-4" />
                    )}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </Field>
            <div className="flex items-center gap-2.5">
              <Checkbox
                checked={remember}
                id={rememberId}
                onCheckedChange={(checked) => setRemember(checked === true)}
              />
              <Label
                className="cursor-pointer font-normal"
                htmlFor={rememberId}
              >
                {t("auth.rememberMe")}
              </Label>
            </div>
            <Button className="w-full" disabled={busy} type="submit">
              {t("auth.login")}
            </Button>
          </form>
        </div>

        <p className="text-muted-foreground text-center text-xs">
          {t("app.tagline")}
        </p>
      </div>
    </div>
  );
}
