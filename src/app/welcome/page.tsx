"use client";

import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppLogo } from "@/components/app-logo";
import { ThemePicker } from "@/components/theme-picker";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/hooks";
import type { ThemeMode } from "@/lib/theme";
import { initThemeListeners, readStoredThemeMode } from "@/lib/theme";
import { markWelcomeCompleted } from "@/lib/welcome";

export default function WelcomePage() {
  const { t } = useI18n();
  const router = useRouter();
  const [theme, setTheme] = useState<ThemeMode>("system");

  useEffect(() => {
    setTheme(readStoredThemeMode());
    return initThemeListeners();
  }, []);

  const continueToSetup = () => {
    markWelcomeCompleted();
    router.replace("/setup");
  };

  return (
    <div className="from-background via-background to-primary/5 flex min-h-svh flex-col bg-linear-to-br">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-10">
        <div className="mb-8 flex items-center gap-3">
          <AppLogo priority size={48} />
          <div>
            <h1 className="text-3xl font-semibold">{t("welcome.title")}</h1>
            <p className="text-muted-foreground mt-1">
              {t("welcome.subtitle")}
            </p>
          </div>
        </div>

        <div className="bg-card space-y-8 rounded-xl border p-6 shadow-sm">
          <div>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: labels a group of controls or a Radix group heading, not a single control */}
            <Label>{t("welcome.theme")}</Label>
            <div className="mt-2">
              <ThemePicker onChange={setTheme} value={theme} />
            </div>
          </div>
        </div>

        <div className="mt-8 flex justify-end">
          <Button
            className="w-fit"
            data-icon="inline-end"
            onClick={continueToSetup}
            type="button"
          >
            {t("welcome.continue")}
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
