"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { SettingsBackupSection } from "@/app/settings/settings-backup-section";
import { SettingsGoogleDriveSection } from "@/app/settings/settings-google-drive-section";
import { SettingsRecoveryCodeSection } from "@/app/settings/settings-recovery-code";
import type { AuditLogRow } from "@/bridge/audit";
import { listRecentAuditLogs } from "@/bridge/audit";
import { getSchemaVersion } from "@/bridge/settings";
import { PageTitle } from "@/components/app-icons";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useI18n } from "@/i18n/hooks";
import { isMudirDesktop } from "@/lib/runtime";

export function SettingsClient() {
  const { t } = useI18n();
  const auditSectionId = useId();

  const [audit, setAudit] = useState<AuditLogRow[]>([]);
  const [schemaVersion, setSchemaVersion] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshAudit = useCallback(async () => {
    setError(null);
    try {
      const rows = await listRecentAuditLogs(100);
      setAudit(rows);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    refreshAudit().catch(() => undefined);
    getSchemaVersion()
      .then(setSchemaVersion)
      .catch(() => setSchemaVersion(null));
  }, [refreshAudit]);

  return (
    <main className="mx-auto max-w-3xl px-6 pb-6">
      <PageHeader>
        <PageTitle href="/settings">{t("settings.title")}</PageTitle>
        <p className="text-muted-foreground mt-1 text-sm">
          {t("settings.backup")}
          {schemaVersion === null ? null : ` · schema v${schemaVersion}`}
        </p>
      </PageHeader>

      {error ? (
        <Alert className="mt-4" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {isMudirDesktop() ? null : (
        <Alert className="mt-4">
          <AlertDescription>{t("settings.browserPreview")}</AlertDescription>
        </Alert>
      )}

      <SettingsBackupSection
        busy={busy}
        onError={(message) => setError(message || null)}
        setBusy={setBusy}
      />

      <SettingsGoogleDriveSection />

      <Card className="mt-8" id="recovery-code">
        <CardHeader>
          <CardTitle>{t("settings.recoveryCode")}</CardTitle>
          <CardDescription>{t("settings.recoveryCodeDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <SettingsRecoveryCodeSection />
        </CardContent>
      </Card>

      <Card className="mt-8" id="help">
        <CardHeader>
          <CardTitle>{t("onboarding.help.title")}</CardTitle>
          <CardDescription>{t("onboarding.help.desc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>{t("onboarding.help.tip1")}</p>
          <p>{t("onboarding.help.tip2")}</p>
        </CardContent>
      </Card>

      <Card className="mt-10">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle id={auditSectionId}>{t("settings.auditLog")}</CardTitle>
          <Button
            data-icon="inline-start"
            disabled={!isMudirDesktop()}
            onClick={() => {
              refreshAudit().catch(() => undefined);
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            <RefreshCw aria-hidden />
            {t("common.refresh")}
          </Button>
        </CardHeader>
        <CardContent className="max-h-96 space-y-2 overflow-y-auto">
          {audit.length === 0 ? (
            <p className="text-muted-foreground text-xs">{t("common.empty")}</p>
          ) : (
            audit.map((row) => (
              <Card className="shadow-none" key={row.id}>
                <CardContent className="p-3 text-xs">
                  <div className="font-mono opacity-70">{row.created_at}</div>
                  <div>
                    <span className="font-medium">{row.action}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {row.entity}
                    </span>
                    <span className="text-muted-foreground font-mono">
                      {" "}
                      {row.entity_id.slice(0, 12)}…
                    </span>
                  </div>
                  {row.payload ? (
                    <div className="mt-1 break-all opacity-80">
                      {row.payload}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </CardContent>
      </Card>
    </main>
  );
}
