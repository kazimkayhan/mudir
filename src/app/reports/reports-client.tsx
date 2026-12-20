"use client";

import { isTauri } from "@tauri-apps/api/core";
import { useRouter, useSearchParams } from "next/navigation";
import { InventoryReport } from "@/app/reports/inventory-report";
import { SalesOverview } from "@/app/reports/sales-overview";
import { PageTitle } from "@/components/app-icons";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/i18n/hooks";
import { routeLiteral } from "@/lib/route";

type ReportsTab = "overview" | "inventory";

const parseReportsTab = (value: string | null): ReportsTab =>
  value === "inventory" ? "inventory" : "overview";

export function ReportsClient() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = parseReportsTab(searchParams.get("tab"));

  return (
    <main className="mx-auto max-w-6xl px-6 pb-10">
      <PageHeader>
        <PageTitle href="/reports">{t("reports.title")}</PageTitle>
        <p className="text-muted-foreground mt-1 text-sm">
          {t("reports.subtitle")}
        </p>
      </PageHeader>

      {isTauri() ? null : (
        <Alert className="mt-4">
          <AlertDescription>{t("common.db.tauriOnly")}</AlertDescription>
        </Alert>
      )}

      <Tabs
        className="mt-6"
        onValueChange={(value) =>
          router.replace(routeLiteral(`/reports?tab=${parseReportsTab(value)}`))
        }
        value={tab}
      >
        <TabsList>
          <TabsTrigger type="button" value="overview">
            {t("reports.tab.overview")}
          </TabsTrigger>
          <TabsTrigger type="button" value="inventory">
            {t("reports.tab.inventory")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <SalesOverview />
        </TabsContent>
        <TabsContent value="inventory">
          <InventoryReport />
        </TabsContent>
      </Tabs>
    </main>
  );
}
