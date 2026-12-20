"use client";

import {
  AlertTriangle,
  FileText,
  PackageX,
  Plus,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { listExpiringBatches } from "@/bridge/batches";
import { getTotalExpensesSince } from "@/bridge/expenses";
import { getTotalApOutstanding } from "@/bridge/purchase-payments";
import { fetchInventoryReport } from "@/bridge/reports";
import { getTotalArOutstanding } from "@/bridge/sale-payments";
import { getDashboardSalesTotals } from "@/bridge/sales";
import { PageTitle } from "@/components/app-icons";
import { GettingStartedChecklist } from "@/components/onboarding/getting-started-checklist";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { emptyMoneyByCurrency } from "@/domain/money/currency";
import { summarizeInventoryReport } from "@/domain/reports/inventory-report";
import { useI18n } from "@/i18n/hooks";
import {
  formatMoneyByCurrency,
  formatMoneyWhole,
  formatNumber,
} from "@/lib/format";
import { translateError } from "@/lib/translate-error";
import { cn } from "@/lib/utils";
import { DashboardCharts } from "./dashboard-charts";

const INVENTORY_REPORT_HREF = "/reports?tab=inventory";

export default function DashboardPage() {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState({
    apOutstanding: emptyMoneyByCurrency(),
    arOutstanding: emptyMoneyByCurrency(),
    expiringLots: 0,
    inStoreToday: 0,
    lowStock: 0,
    monthExpenses: 0,
    onlineToday: 0,
    outOfStock: 0,
    pendingOrders: 0,
  });

  const refresh = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const monthStart = `${today.slice(0, 7)}-01T00:00:00.000Z`;
      const [totals, monthExpenses, ap, ar, expiring, stock] =
        await Promise.all([
          getDashboardSalesTotals(),
          getTotalExpensesSince(monthStart),
          getTotalApOutstanding(),
          getTotalArOutstanding(),
          listExpiringBatches(30),
          fetchInventoryReport(),
        ]);
      const { statusCounts } = summarizeInventoryReport(stock);
      setKpis({
        apOutstanding: ap,
        arOutstanding: ar,
        expiringLots: expiring.length,
        inStoreToday: totals.inStoreToday,
        lowStock: statusCounts.low,
        monthExpenses,
        onlineToday: totals.onlineToday,
        outOfStock: statusCounts.out,
        pendingOrders: totals.pendingOrders,
      });
    } catch (e: unknown) {
      setError(translateError(t, e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  return (
    <main className="mx-auto max-w-5xl px-6 pb-6">
      <PageHeader>
        <PageTitle href="/dashboard">{t("dashboard.title")}</PageTitle>
      </PageHeader>

      {error ? (
        <Alert className="mt-4" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <GettingStartedChecklist />

      <section className="mt-6 flex flex-wrap gap-3">
        <Button asChild className="h-12 px-6 text-base" size="lg">
          <Link href="/sales?tab=checkout">
            <ShoppingCart aria-hidden />
            {t("dashboard.newSale")}
          </Link>
        </Button>
        <Button asChild className="h-12" size="lg" variant="outline">
          <Link href="/purchases">
            <Truck aria-hidden />
            {t("dashboard.receiveStock")}
          </Link>
        </Button>
        <Button asChild className="h-12" size="lg" variant="outline">
          <Link href="/products">
            <Plus aria-hidden />
            {t("products.add")}
          </Link>
        </Button>
      </section>

      <section className="mt-8">
        <h2 className="text-muted-foreground mb-3 text-sm font-medium">
          {t("dashboard.today")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            href="/sales?tab=history"
            icon={<ShoppingCart aria-hidden className="text-primary size-4" />}
            loading={loading}
            title={t("dashboard.todayInStore")}
            value={formatMoneyWhole(kpis.inStoreToday)}
          />
          <KpiCard
            href="/sales?tab=history"
            icon={<TrendingUp aria-hidden className="text-primary size-4" />}
            loading={loading}
            title={t("dashboard.todayOnline")}
            value={formatMoneyWhole(kpis.onlineToday)}
          />
          <KpiCard
            href="/finance"
            icon={<Wallet aria-hidden className="text-primary size-4" />}
            loading={loading}
            title={t("dashboard.monthExpenses")}
            value={formatMoneyWhole(kpis.monthExpenses)}
          />
          <KpiCard
            href="/customers"
            icon={<Users aria-hidden className="text-primary size-4" />}
            loading={loading}
            title={t("dashboard.arOutstanding")}
            value={formatMoneyByCurrency(kpis.arOutstanding)}
          />
          <KpiCard
            href="/purchases"
            icon={<Truck aria-hidden className="text-primary size-4" />}
            loading={loading}
            title={t("dashboard.apOutstanding")}
            value={formatMoneyByCurrency(kpis.apOutstanding)}
          />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-muted-foreground mb-3 text-sm font-medium">
          {t("dashboard.attention")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            href={INVENTORY_REPORT_HREF}
            icon={<PackageX aria-hidden className="text-destructive size-4" />}
            loading={loading}
            title={t("dashboard.outOfStock")}
            tone={kpis.outOfStock > 0 ? "warning" : "default"}
            value={formatNumber(kpis.outOfStock)}
          />
          <KpiCard
            href={INVENTORY_REPORT_HREF}
            icon={
              <AlertTriangle aria-hidden className="size-4 text-amber-600" />
            }
            loading={loading}
            title={t("dashboard.lowStock")}
            tone={kpis.lowStock > 0 ? "warning" : "default"}
            value={formatNumber(kpis.lowStock)}
          />
          <KpiCard
            href="/sales?tab=orders"
            icon={<FileText aria-hidden className="size-4 text-amber-600" />}
            loading={loading}
            title={t("dashboard.pendingOrders")}
            value={formatNumber(kpis.pendingOrders)}
          />
          {kpis.expiringLots > 0 ? (
            <KpiCard
              href="/inventory"
              icon={
                <AlertTriangle aria-hidden className="size-4 text-amber-600" />
              }
              loading={loading}
              title={t("dashboard.expiringLots")}
              tone="warning"
              value={formatNumber(kpis.expiringLots)}
            />
          ) : null}
        </div>
      </section>

      <div className="mt-8">
        <DashboardCharts />
      </div>
    </main>
  );
}

/** A whole-card link: the title, the figure, and one big click target. */
function KpiCard({
  href,
  icon,
  loading,
  title,
  tone = "default",
  value,
}: {
  href: string;
  icon: React.ReactNode;
  loading: boolean;
  title: string;
  tone?: "default" | "warning";
  value: string;
}) {
  return (
    <Link
      className="focus-visible:ring-ring rounded-xl outline-none focus-visible:ring-2"
      href={href as Route}
    >
      <Card
        className={cn(
          "hover:bg-muted/50 h-full transition-colors",
          tone === "warning" && "border-amber-500/50"
        )}
      >
        <CardContent className="flex flex-col gap-2">
          <span className="text-muted-foreground flex items-center gap-2 text-sm">
            {icon}
            {title}
          </span>
          {loading ? (
            <Skeleton className="h-7 w-24" />
          ) : (
            <span className="text-xl font-semibold tabular-nums">{value}</span>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
