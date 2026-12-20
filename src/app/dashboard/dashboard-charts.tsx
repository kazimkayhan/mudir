"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import type { ExpenseCategoryPoint, SalesDayPoint } from "@/bridge/reports";
import {
  fetchExpenseTotalsByCategory,
  fetchSalesDailySeries,
} from "@/bridge/reports";
import {
  DailySalesChart,
  MeterList,
  percentOf,
} from "@/components/report-charts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n/hooks";
import { expenseCategoryLabel } from "@/lib/expense-category";
import { formatMoneyWhole, formatNumber } from "@/lib/format";
import { isMudirDesktop } from "@/lib/runtime";
import { translateError } from "@/lib/translate-error";

/** Both dashboard charts cover the same window; their titles say so. */
const DASHBOARD_DAYS = 30;
const CHART_HEIGHT = 220;

export function DashboardCharts() {
  const { t } = useI18n();
  const salesTitleId = useId();
  const expensesTitleId = useId();
  const [salesSeries, setSalesSeries] = useState<SalesDayPoint[]>([]);
  const [expenses, setExpenses] = useState<ExpenseCategoryPoint[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [series, expenseTotals] = await Promise.all([
        fetchSalesDailySeries(DASHBOARD_DAYS),
        fetchExpenseTotalsByCategory(DASHBOARD_DAYS),
      ]);
      setSalesSeries(series);
      setExpenses(expenseTotals);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(translateError(t, message));
    }
  }, [t]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const hasSales = salesSeries.some((point) => point.total > 0);
  const expenseTotal = expenses.reduce((sum, row) => sum + row.total, 0);
  const expenseRows = expenses.map((row) => ({
    detail: `${formatNumber(percentOf(row.total, expenseTotal))}٪`,
    id: row.category,
    label: expenseCategoryLabel(t, row.category),
    length: percentOf(row.total, expenses[0]?.total ?? 0),
    value: formatMoneyWhole(row.total),
  }));

  return (
    <section aria-label={t("dashboard.title")} className="mt-10 space-y-6">
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle id={salesTitleId}>
              {t("dashboard.charts.salesTrend")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {hasSales ? (
              <DailySalesChart data={salesSeries} height={CHART_HEIGHT} />
            ) : (
              <p className="text-muted-foreground py-6 text-sm">
                {t("dashboard.charts.noData")}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle id={expensesTitleId}>
              {t("dashboard.charts.expenses")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {expenseRows.length > 0 ? (
              <MeterList rows={expenseRows} />
            ) : (
              <p className="text-muted-foreground py-6 text-sm">
                {t("dashboard.charts.noData")}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {isMudirDesktop() ? (
        <Button
          data-icon="inline-start"
          onClick={() => {
            load().catch(() => undefined);
          }}
          type="button"
          variant="outline"
        >
          <RefreshCw aria-hidden />
          {t("common.refresh")}
        </Button>
      ) : (
        <Alert>
          <AlertDescription>{t("common.db.tauriOnly")}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}
