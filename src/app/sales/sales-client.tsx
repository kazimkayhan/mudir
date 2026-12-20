"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SalesCheckoutTab } from "@/app/sales/components/sales-checkout-tab";
import { SalesHistoryTab } from "@/app/sales/components/sales-history-tab";
import { SalesOrdersTab } from "@/app/sales/components/sales-orders-tab";
import type { SalesOverviewData } from "@/app/sales/components/sales-overview";
import { SalesOverview } from "@/app/sales/components/sales-overview";
import type { SalesTab } from "@/app/sales/types";
import { parseSalesTab } from "@/app/sales/types";
import { getTotalArOutstanding } from "@/bridge/sale-payments";
import { getDashboardSalesTotals } from "@/bridge/sales";
import { PageTitle } from "@/components/app-icons";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { emptyMoneyByCurrency } from "@/domain/money/currency";
import { useI18n } from "@/i18n/hooks";
import { routeLiteral } from "@/lib/route";
import { isMudirDesktop } from "@/lib/runtime";

const EMPTY_OVERVIEW: SalesOverviewData = {
  arOutstanding: emptyMoneyByCurrency(),
  inStoreToday: 0,
  onlineToday: 0,
  pendingOrders: 0,
};

export function SalesClient() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = parseSalesTab(searchParams.get("tab"));
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overview, setOverview] = useState<SalesOverviewData>(EMPTY_OVERVIEW);
  const [historyRefreshToken, setHistoryRefreshToken] = useState(0);

  const refreshOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const [totals, arOutstanding] = await Promise.all([
        getDashboardSalesTotals(),
        getTotalArOutstanding(),
      ]);
      setOverview({
        arOutstanding,
        inStoreToday: totals.inStoreToday,
        onlineToday: totals.onlineToday,
        pendingOrders: totals.pendingOrders,
      });
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshOverview().catch(() => undefined);
  }, [refreshOverview]);

  const onSalesChanged = useCallback(async () => {
    await refreshOverview();
    setHistoryRefreshToken((current) => current + 1);
  }, [refreshOverview]);

  const setTab = (value: SalesTab) => {
    router.replace(routeLiteral(`/sales?tab=${value}`));
  };

  return (
    <main className="mx-auto max-w-6xl px-6 pb-6">
      <PageHeader>
        <PageTitle href="/sales">{t("sales.title")}</PageTitle>
        <p className="text-muted-foreground mt-1 text-sm">
          {t("sales.subtitle")}{" "}
          <Badge className="font-mono font-normal" variant="outline">
            Ctrl+Enter
          </Badge>
        </p>
      </PageHeader>

      {isMudirDesktop() ? null : (
        <Alert className="mt-4">
          <AlertDescription>{t("common.db.tauriOnly")}</AlertDescription>
        </Alert>
      )}

      <SalesOverview
        data={overview}
        loading={overviewLoading}
        onSelectTab={setTab}
      />

      <Tabs
        className="mt-8"
        onValueChange={(value) => setTab(parseSalesTab(value))}
        value={tab}
      >
        <TabsList>
          <TabsTrigger type="button" value="checkout">
            {t("sales.tabs.checkout")}
          </TabsTrigger>
          <TabsTrigger type="button" value="history">
            {t("sales.tabs.history")}
          </TabsTrigger>
          <TabsTrigger type="button" value="orders">
            {t("sales.tabs.orders")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="checkout">
          <SalesCheckoutTab onSaleComplete={onSalesChanged} />
        </TabsContent>
        <TabsContent value="history">
          <SalesHistoryTab
            onChanged={onSalesChanged}
            refreshToken={historyRefreshToken}
          />
        </TabsContent>
        <TabsContent value="orders">
          <SalesOrdersTab onChanged={onSalesChanged} />
        </TabsContent>
      </Tabs>
    </main>
  );
}
