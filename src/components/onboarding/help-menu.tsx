"use client";

import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslations } from "@/i18n/hooks";
import { resetChecklistDismissed } from "@/lib/onboarding-storage";

export function HelpMenu() {
  const t = useTranslations();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("onboarding.help.title")}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <CircleHelp aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href="/dashboard">{t("onboarding.help.checklist")}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            resetChecklistDismissed();
          }}
        >
          {t("onboarding.help.reset")}
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings#help">{t("onboarding.help.settings")}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
