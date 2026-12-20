"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Download, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchInventoryReport, inventoryReportCsv } from "@/bridge/reports";
import { DataTable } from "@/components/data-table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  InventoryReportRow,
  InventoryStockStatus,
} from "@/domain/reports/inventory-report";
import {
  LOW_STOCK_COVER_DAYS,
  SALES_WINDOW_DAYS,
  SLOW_MOVING_DAYS,
  summarizeInventoryReport,
} from "@/domain/reports/inventory-report";
import type { TranslationKey } from "@/i18n";
import { useI18n } from "@/i18n/hooks";
import { toastSuccess } from "@/lib/app-toast";
import { formatMoney, formatMoneyByCurrency } from "@/lib/format";
import { translateError } from "@/lib/translate-error";
import { cn } from "@/lib/utils";

type StatusFilter = InventoryStockStatus | "all";

const STATUS_FILTERS: StatusFilter[] = ["all", "out", "low", "slow", "ok"];

const STATUS_LABEL_KEYS: Record<StatusFilter, TranslationKey> = {
  all: "reports.inventory.status.all",
  low: "reports.inventory.status.low",
  ok: "reports.inventory.status.ok",
  out: "reports.inventory.status.out",
  slow: "reports.inventory.status.slow",
};

// Most urgent first, so sorting by status puts problems at the top.
const STATUS_RANK: Record<InventoryStockStatus, number> = {
  low: 1,
  ok: 3,
  out: 0,
  slow: 2,
};

const STATUS_BADGE: Record<
  InventoryStockStatus,
  { className?: string; variant: "destructive" | "outline" | "secondary" }
> = {
  low: {
    className: "border-amber-500/50 text-amber-700 dark:text-amber-400",
    variant: "outline",
  },
  ok: { variant: "outline" },
  out: { variant: "destructive" },
  slow: { variant: "secondary" },
};

const NUMBER_FORMAT = new Intl.NumberFormat("fa-AF");
const DATE_FORMAT = new Intl.DateTimeFormat("fa-AF", { dateStyle: "medium" });

const downloadCsv = (csv: string) => {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mudir-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

function SummaryCard({
  hint,
  title,
  value,
}: {
  hint?: string;
  title: string;
  value: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-muted-foreground text-sm font-normal">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xl font-semibold tabular-nums">{value}</p>
        {hint ? (
          <p className="text-muted-foreground mt-1 text-xs">{hint}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function ProductCell({ row }: { row: InventoryReportRow }) {
  const { t } = useI18n();
  const codes = [row.sku, row.barcode].filter(Boolean).join(" · ");
  return (
    <div className="min-w-40">
      <div className="flex flex-wrap items-center gap-2 font-medium">
        {row.name}
        {row.condition === "used" ? (
          <Badge variant="outline">{t("products.condition.used")}</Badge>
        ) : null}
      </div>
      {codes ? (
        <div className="text-muted-foreground text-xs">
          {t("reports.inventory.code", { code: codes })}
        </div>
      ) : null}
    </div>
  );
}

/** "۱۷۰ روز پیش" reads straight against the 90-day بی‌فروش rule; the date is secondary. */
function LastSaleCell({ row }: { row: InventoryReportRow }) {
  const { t } = useI18n();
  const days = NUMBER_FORMAT.format(row.daysWithoutSale);
  if (!row.lastSoldAt) {
    return (
      <div>
        <div className="text-muted-foreground">
          {t("reports.inventory.neverSold")}
        </div>
        <div className="text-muted-foreground text-xs">
          {t("reports.inventory.addedDaysAgo", { days })}
        </div>
      </div>
    );
  }
  return (
    <div>
      <div>
        {row.daysWithoutSale === 0
          ? t("reports.inventory.today")
          : t("reports.inventory.daysAgo", { days })}
      </div>
      <div className="text-muted-foreground text-xs">
        {DATE_FORMAT.format(new Date(row.lastSoldAt))}
      </div>
    </div>
  );
}

export function InventoryReport() {
  const { t } = useI18n();
  const [rows, setRows] = useState<InventoryReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchInventoryReport());
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(translateError(t, message));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const summary = summarizeInventoryReport(rows);
  const visibleRows =
    filter === "all" ? rows : rows.filter((row) => row.status === filter);
  const statusLabel = (status: InventoryStockStatus) =>
    t(STATUS_LABEL_KEYS[status]);

  const columns = useMemo<ColumnDef<InventoryReportRow>[]>(
    () => [
      {
        accessorKey: "name",
        cell: ({ row }) => <ProductCell row={row.original} />,
        header: t("reports.inventory.col.product"),
      },
      {
        accessorFn: (row) => STATUS_RANK[row.status],
        cell: ({ row }) => {
          const badge = STATUS_BADGE[row.original.status];
          return (
            <Badge
              className={cn("whitespace-nowrap", badge.className)}
              variant={badge.variant}
            >
              {t(STATUS_LABEL_KEYS[row.original.status])}
            </Badge>
          );
        },
        header: t("common.status"),
        id: "status",
      },
      {
        accessorKey: "onHandQty",
        cell: ({ row }) => (
          <span
            className={cn(
              "font-medium",
              row.original.onHandQty < 0 && "text-destructive"
            )}
          >
            {NUMBER_FORMAT.format(row.original.onHandQty)}
          </span>
        ),
        header: t("reports.inventory.col.onHand"),
      },
      {
        accessorKey: "soldInWindow",
        cell: ({ row }) => NUMBER_FORMAT.format(row.original.soldInWindow),
        header: t("reports.inventory.col.soldRecent", {
          days: NUMBER_FORMAT.format(SALES_WINDOW_DAYS),
        }),
      },
      {
        accessorKey: "daysWithoutSale",
        cell: ({ row }) => <LastSaleCell row={row.original} />,
        header: t("reports.inventory.col.lastSold"),
      },
      {
        accessorKey: "stockCostValue",
        cell: ({ row }) =>
          formatMoney(row.original.stockCostValue, row.original.currency),
        header: t("reports.inventory.col.stockValue"),
      },
    ],
    [t]
  );

  const exportCsv = () => {
    const headers = [
      t("reports.inventory.col.product"),
      t("reports.inventory.col.sku"),
      t("reports.inventory.col.barcode"),
      t("reports.inventory.col.onHand"),
      t("currency.label"),
      t("products.costPrice"),
      t("products.salePrice"),
      t("reports.inventory.col.stockValue"),
      t("reports.inventory.saleValue"),
      t("reports.inventory.col.soldRecent", { days: SALES_WINDOW_DAYS }),
      t("reports.inventory.col.lastSold"),
      t("common.status"),
    ];
    downloadCsv(
      inventoryReportCsv(visibleRows, headers, (row) => statusLabel(row.status))
    );
    toastSuccess(t("common.toast.exported"));
  };

  return (
    <section aria-labelledby="inventory-report-title" className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold" id="inventory-report-title">
            {t("reports.inventory.title")}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {t("reports.inventory.description", {
              days: NUMBER_FORMAT.format(SALES_WINDOW_DAYS),
            })}
          </p>
        </div>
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
            disabled={visibleRows.length === 0}
            onClick={exportCsv}
            type="button"
          >
            <Download aria-hidden />
            CSV
          </Button>
        </div>
      </div>

      {error ? (
        <Alert className="mt-4" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          hint={t("reports.inventory.unitsInStock", {
            count: NUMBER_FORMAT.format(summary.totalUnits),
          })}
          title={t("reports.inventory.productCount")}
          value={NUMBER_FORMAT.format(summary.productCount)}
        />
        <SummaryCard
          title={t("reports.inventory.costValue")}
          value={formatMoneyByCurrency(summary.stockCostValue, formatMoney)}
        />
        <SummaryCard
          title={t("reports.inventory.saleValue")}
          value={formatMoneyByCurrency(summary.stockSaleValue, formatMoney)}
        />
        <SummaryCard
          title={t("reports.inventory.potentialProfit")}
          value={formatMoneyByCurrency(summary.potentialProfit, formatMoney)}
        />
      </div>

      <Card className="mt-6">
        <CardHeader className="gap-3">
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">
              {t("reports.inventory.filterLabel")}
            </legend>
            {STATUS_FILTERS.map((value) => {
              const count =
                value === "all"
                  ? summary.productCount
                  : summary.statusCounts[value];
              return (
                <Button
                  aria-pressed={filter === value}
                  key={value}
                  onClick={() => setFilter(value)}
                  size="sm"
                  type="button"
                  variant={filter === value ? "default" : "outline"}
                >
                  {t(STATUS_LABEL_KEYS[value])}
                  <span className="tabular-nums opacity-80">
                    {NUMBER_FORMAT.format(count)}
                  </span>
                </Button>
              );
            })}
          </fieldset>
          <p className="text-muted-foreground text-xs leading-relaxed">
            {t("reports.inventory.statusHelp", {
              days: NUMBER_FORMAT.format(SALES_WINDOW_DAYS),
              lowDays: NUMBER_FORMAT.format(LOW_STOCK_COVER_DAYS),
              slowDays: NUMBER_FORMAT.format(SLOW_MOVING_DAYS),
            })}
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={visibleRows}
            emptyMessage={
              loading ? t("common.loading") : t("reports.inventory.empty")
            }
            getSearchText={(row) =>
              [row.name, row.sku, row.barcode].filter(Boolean).join(" ")
            }
            initialSorting={[{ desc: false, id: "status" }]}
            pageSize={50}
            tableClassName="min-w-[760px]"
          />
        </CardContent>
      </Card>
    </section>
  );
}
