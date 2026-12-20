"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getBusinessSettings } from "@/bridge/settings";
import { hasPasswordUsers } from "@/bridge/users";
import { Button } from "@/components/ui/button";
import { resolveAuthRedirect } from "@/domain/auth/routing";
import { getStoredSession, isSessionValid } from "@/domain/auth/session";
import { useI18n } from "@/i18n/hooks";
import { routeLiteral } from "@/lib/route";
import { isMudirDesktop } from "@/lib/runtime";
import { isWelcomeCompleted } from "@/lib/welcome";

type GateState = "checking" | "ready" | "failed";

const DATA_DRIVE_MISSING = "storage.dataDriveMissing";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<GateState>("checking");
  const [dataDriveMissing, setDataDriveMissing] = useState(false);

  useEffect(() => {
    // A newer pathname supersedes this check; ignore its result.
    let superseded = false;

    const check = async () => {
      const [settings, hasUsers] = await Promise.all([
        getBusinessSettings(),
        hasPasswordUsers(),
      ]);
      if (superseded) {
        return;
      }
      const redirect = resolveAuthRedirect({
        authed: isSessionValid(getStoredSession()),
        hasUsers,
        onboardingCompleted: settings.onboardingCompleted,
        pathname,
        welcomeDone: isWelcomeCompleted(),
      });
      if (redirect) {
        router.replace(routeLiteral(redirect));
        return;
      }
      setState("ready");
    };

    check().catch((error: unknown) => {
      if (superseded) {
        return;
      }
      setDataDriveMissing(String(error).includes(DATA_DRIVE_MISSING));
      // The browser-only UI preview has no SQLite backend, so let it render.
      // In the desktop app, never fall through past the login check.
      setState(isMudirDesktop() ? "failed" : "ready");
    });

    return () => {
      superseded = true;
    };
  }, [pathname, router]);

  if (state === "failed") {
    return (
      <main className="flex h-svh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="max-w-md leading-relaxed" role="alert">
          {dataDriveMissing
            ? t("storage.dataDriveMissing")
            : t("common.startupFailed")}
        </p>
        <Button
          onClick={() => {
            // A full reload also drops the session-cached database handle.
            window.location.reload();
          }}
          type="button"
        >
          {t("common.retry")}
        </Button>
      </main>
    );
  }

  if (state === "checking") {
    return (
      <output
        aria-label={t("common.loading")}
        className="flex h-svh items-center justify-center"
      >
        <span className="border-primary size-8 animate-spin rounded-full border-2 border-t-transparent motion-reduce:animate-none" />
      </output>
    );
  }

  return <>{children}</>;
}
