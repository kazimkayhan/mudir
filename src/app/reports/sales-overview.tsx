"use client";

import { Download, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type {
  ArAgingCustomerRow,
  ExpenseCategoryPoint,
  SalesDayPoint,
  TopProductPoint,
} from "@/bridge/reports";
import {
  fetchArAgingReport,
  fetchChannelTotals,
  fetchExpenseTotalsByCategory,
  fetchPlSummary,
  fetchSalesDailySeries,
  fetchTopProducts,
  salesCsvWithBom,
} from "@/bridge/reports";
import type { MeterRow } from "@/components/report-charts";
import {
  DailySalesChart,
  MeterList,
  percentOf,
} from "@/components/report-charts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { MoneyByCurrency } from "@/domain/money/currency";
import type { ArAgingBucket } from "@/domain/reports/ar-aging";
import type { ChannelTotals, PlLiteSummary } from "@/domain/reports/rollup";
import { useI18n } from "@/i18n/hooks";
import { toastSuccess } from "@/lib/app-toast";
import { expenseCategoryLabel } from "@/lib/expense-category";
import {
  formatMoneyByCurrency,
  formatMoneyWhole,
  formatNumber,
} from "@/lib/format";
import { translateError } from "@/lib/translate-error";
import { cn } from "@/lib/utils";

const PERIOD_OPTIONS = [7, 30, 90] as const;
type PeriodDays = (typeof PERIOD_OPTIONS)[number];

const CHART_HEIGHT = 240;
const TOP_PRODUCT_LIMIT = 8;

const EMPTY_AGING: ArAgingBucket = {
  current: 0,
  days31to60: 0,
  days61to90: 0,
  over90: 0,
  total: 0,
};

interface OverviewData {
  arAging: {
    customers: ArAgingCustomerRow[];
    outstanding: MoneyByCurrency;
    totals: ArAgingBucket;
  };
  channels: ChannelTotals;
  expenses: ExpenseCategoryPoint[];
  pl: PlLiteSummary;
  sales: SalesDayPoint[];
  topProducts: TopProductPoint[];
}

const EMPTY_DATA: OverviewData = {
  arAging: {
    customers: [],
    outstanding: { AFN: 0, USD: 0 },
    totals: EMPTY_AGING,
  },
  channels: { inStore: 0, net: 0, online: 0, returns: 0 },
  expenses: [],
  pl: { cogs: 0, expenses: 0, net: 0, revenue: 0 },
  sales: [],
  topProducts: [],
};

const downloadSalesCsv = (rows: SalesDayPoint[]) => {
  const blob = new Blob([salesCsvWithBom(rows)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mudir-sales-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

function StatTile({
  hint,
  label,
  tone = "default",
  value,
}: {
  hint: string;
  label: string;
  tone?: "default" | "negative";
  value: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1">
        <span className="text-muted-foreground text-sm">{label}</span>
        <span
          className={cn(
            "text-2xl font-semibold tabular-nums",
            tone === "negative" && "text-destructive"
          )}
        >
          {value}
        </span>
        <span className="text-muted-foreground text-xs">{hint}</span>
      </CardContent>
    </Card>
  );
}

function StatementRow({
  emphasis = false,
  label,
  value,
}: {
  emphasis?: boolean;
  label: string;
  value: number;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 py-2 text-sm",
        emphasis && "border-t font-semibold"
      )}
    >
      <span>{label}</span>
      <span className={cn("tabular-nums", value < 0 && "text-destructive")}>
        {formatMoneyWhole(value)}
      </span>
    </div>
  );
}

function EmptyNote({ children }: { children: string }) {
  return <p className="text-muted-foreground py-6 text-sm">{children}</p>;
}

export function SalesOverview() {
  const { t } = useI18n();
  const [days, setDays] = useState<PeriodDays>(30);
  const [data, setData] = useState<OverviewData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sales, channels, pl, expenses, topProducts, arAging] =
        await Promise.all([
          fetchSalesDailySeries(days),
          fetchChannelTotals(days),
          fetchPlSummary(days),
          fetchExpenseTotalsByCategory(days),
          fetchTopProducts(TOP_PRODUCT_LIMIT, days),
          fetchArAgingReport(),
        ]);
      setData({ arAging, channels, expenses, pl, sales, topProducts });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(translateError(t, message));
    } finally {
      setLoading(false);
    }
  }, [days, t]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const { arAging, channels, expenses, pl, sales, topProducts } = data;
  const periodHint = t("reports.periodHint", { days: formatNumber(days) });
  const grossProfit = pl.revenue - pl.cogs;
  const hasSales = sales.some((point) => point.total > 0);
  const expenseTotal = expenses.reduce((sum, row) => sum + row.total, 0);
  const topRevenue = topProducts[0]?.revenue ?? 0;
  const channelTotal = channels.inStore + channels.online;

  const channelRows: MeterRow[] = [
    {
      detail: `${formatNumber(percentOf(channels.inStore, channelTotal))}٪`,
      id: "in-store",
      label: t("reports.inStore"),
      length: percentOf(channels.inStore, channelTotal),
      value: formatMoneyWhole(channels.inStore),
    },
    {
      detail: `${formatNumber(percentOf(channels.online, channelTotal))}٪`,
      id: "online",
      label: t("reports.online"),
      length: percentOf(channels.online, channelTotal),
      value: formatMoneyWhole(channels.online),
    },
  ];

  const expenseRows: MeterRow[] = expenses.map((row) => ({
    detail: `${formatNumber(percentOf(row.total, expenseTotal))}٪`,
    id: row.category,
    label: expenseCategoryLabel(t, row.category),
    length: percentOf(row.total, expenses[0]?.total ?? 0),
    value: formatMoneyWhole(row.total),
  }));

  const topProductRows: MeterRow[] = topProducts.map((row) => ({
    detail: `${formatNumber(row.quantity)} ${t("purchases.qty")}`,
    id: row.productId,
    label: row.name,
    length: percentOf(row.revenue, topRevenue),
    value: formatMoneyWhole(row.revenue),
  }));

  const agingRows: MeterRow[] = (
    [
      ["current", "reports.arCurrent"],
      ["days31to60", "reports.ar31_60"],
      ["days61to90", "reports.ar61_90"],
      ["over90", "reports.arOver90"],
    ] as const
  ).map(([bucket, labelKey]) => ({
    id: bucket,
    label: t(labelKey),
    length: percentOf(arAging.totals[bucket], arAging.totals.total),
    value: formatMoneyWhole(arAging.totals[bucket]),
  }));

  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset className="bg-muted flex gap-1 rounded-full p-1">
          <legend className="sr-only">{t("reports.period.label")}</legend>
          {PERIOD_OPTIONS.map((option) => (
            <Button
              aria-pressed={days === option}
              className="rounded-full"
              key={option}
              onClick={() => setDays(option)}
              size="sm"
              type="button"
              variant={days === option ? "default" : "ghost"}
            >
              {t("reports.period.days", { days: formatNumber(option) })}
            </Button>
          ))}
        </fieldset>
        <div className="flex gap-2">
          <Button
            data-icon="inline-start"
            disabled={loading}
            onClick={() => {
              load().catch(() => undefined);
            }}
            type="button"
            variant="outline"
          >
            <RefreshCw aria-hidden />
            {t("common.refresh")}
          </Button>
          <Button
            data-icon="inline-start"
            disabled={!hasSales}
            onClick={() => {
              downloadSalesCsv(sales);
              toastSuccess(t("common.toast.exported"));
            }}
            type="button"
            variant="outline"
          >
            <Download aria-hidden />
            CSV
          </Button>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          hint={periodHint}
          label={t("reports.netSales")}
          value={formatMoneyWhole(channels.net)}
        />
        <StatTile
          hint={periodHint}
          label={t("reports.netProfit")}
          tone={pl.net < 0 ? "negative" : "default"}
          value={formatMoneyWhole(pl.net)}
        />
        <StatTile
          hint={periodHint}
          label={t("finance.title")}
          value={formatMoneyWhole(pl.expenses)}
        />
        <StatTile
          hint={
            arAging.outstanding.USD > 0
              ? t("reports.receivablesInAfn", {
                  amount: formatMoneyWhole(arAging.totals.total),
                })
              : t("reports.asOfToday")
          }
          label={t("reports.receivables")}
          value={formatMoneyByCurrency(arAging.outstanding)}
        />
      </div>
      <p className="text-muted-foreground -mt-3 text-xs">
        {t("reports.amountsInAfn")}
      </p>

      <Card>
        <CardHeader>
          <CardTitle>{t("reports.dailySales")}</CardTitle>
        </CardHeader>
        <CardContent>
          {hasSales ? (
            <DailySalesChart data={sales} height={CHART_HEIGHT} />
          ) : (
            <EmptyNote>{t("reports.noDataInPeriod")}</EmptyNote>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("reports.pl")}</CardTitle>
          </CardHeader>
          <CardContent>
            <StatementRow label={t("reports.revenue")} value={pl.revenue} />
            <StatementRow label={t("reports.cogs")} value={-pl.cogs} />
            <StatementRow
              emphasis
              label={t("reports.grossProfit")}
              value={grossProfit}
            />
            <StatementRow label={t("finance.title")} value={-pl.expenses} />
            <StatementRow
              emphasis
              label={t("reports.netProfit")}
              value={pl.net}
            />
            <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
              {t("reports.cogsNote")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("reports.salesByChannel")}</CardTitle>
          </CardHeader>
          <CardContent>
            {channelTotal > 0 ? (
              <MeterList rows={channelRows} />
            ) : (
              <EmptyNote>{t("reports.noDataInPeriod")}</EmptyNote>
            )}
            {channels.returns > 0 ? (
              <p className="text-muted-foreground mt-4 text-xs">
                {t("reports.returnsNote", {
                  amount: formatMoneyWhole(channels.returns),
                })}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("reports.topProducts")}</CardTitle>
          </CardHeader>
          <CardContent>
            {topProductRows.length > 0 ? (
              <MeterList rows={topProductRows} />
            ) : (
              <EmptyNote>{t("reports.noDataInPeriod")}</EmptyNote>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("reports.expensesByCategory")}</CardTitle>
          </CardHeader>
          <CardContent>
            {expenseRows.length > 0 ? (
              <MeterList rows={expenseRows} />
            ) : (
              <EmptyNote>{t("reports.noDataInPeriod")}</EmptyNote>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("reports.arAging")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {arAging.customers.length === 0 ? (
            <EmptyNote>{t("reports.noReceivables")}</EmptyNote>
          ) : (
            <>
              <MeterList rows={agingRows} />
              <div className="overflow-x-auto">
                <Table className="min-w-[560px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("customers.title")}</TableHead>
                      <TableHead>{t("reports.arCurrent")}</TableHead>
                      <TableHead>{t("reports.ar31_60")}</TableHead>
                      <TableHead>{t("reports.ar61_90")}</TableHead>
                      <TableHead>{t("reports.arOver90")}</TableHead>
                      <TableHead>{t("common.total")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {arAging.customers.map((row) => (
                      <TableRow key={row.customerId}>
                        <TableCell className="font-medium">
                          {row.customerName}
                        </TableCell>
                        <TableCell>
                          {formatMoneyWhole(row.aging.current)}
                        </TableCell>
                        <TableCell>
                          {formatMoneyWhole(row.aging.days31to60)}
                        </TableCell>
                        <TableCell>
                          {formatMoneyWhole(row.aging.days61to90)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            row.aging.over90 > 0 && "text-destructive"
                          )}
                        >
                          {formatMoneyWhole(row.aging.over90)}
                        </TableCell>
                        <TableCell className="font-semibold">
                          {formatMoneyWhole(row.aging.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
