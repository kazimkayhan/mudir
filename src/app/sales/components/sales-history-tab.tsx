"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SaleDetailDialog } from "@/app/sales/components/sale-detail-dialog";
import type { SaleListRow } from "@/bridge/sales";
import { listSales } from "@/bridge/sales";
import { DataTable } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { parseCurrency } from "@/domain/money/currency";
import { useI18n } from "@/i18n/hooks";
import { formatDate, formatMoney } from "@/lib/format";
import { getSaleAmounts, saleDisplayStatusKey } from "@/lib/sale-display";

interface SalesHistoryTabProps {
  onChanged: () => Promise<void>;
  refreshToken: number;
}

type ChannelFilter = "all" | "in_store" | "online";
type StatusFilter = "all" | "paid" | "partial" | "unpaid" | "returned";

function saleStatus(
  row: SaleListRow
): "paid" | "partial" | "returned" | "unpaid" {
  return getSaleAmounts(row).displayStatus;
}

function saleStatusLabel(
  status: ReturnType<typeof saleStatus>,
  t: (key: import("@/i18n").TranslationKey) => string
): string {
  return t(saleDisplayStatusKey(status));
}

export function SalesHistoryTab({
  refreshToken,
  onChanged,
}: SalesHistoryTabProps) {
  const { t } = useI18n();
  const [sales, setSales] = useState<SaleListRow[]>([]);
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [detailSaleId, setDetailSaleId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setSales(await listSales(100));
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshToken prop intentionally retriggers fetch
  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh, refreshToken]);

  const filteredSales = useMemo(
    () =>
      sales.filter((row) => {
        if (channelFilter !== "all" && row.channel !== channelFilter) {
          return false;
        }
        const status = saleStatus(row);
        if (statusFilter !== "all" && status !== statusFilter) {
          return false;
        }
        return true;
      }),
    [channelFilter, sales, statusFilter]
  );

  const columns = useMemo<ColumnDef<SaleListRow>[]>(
    () => [
      {
        accessorKey: "created_at",
        cell: ({ getValue }) => formatDate(getValue() as string),
        header: t("inventory.col.date"),
      },
      {
        accessorKey: "id",
        cell: ({ getValue }) => (
          <span className="font-mono text-xs">
            {(getValue() as string).slice(0, 10)}…
          </span>
        ),
        header: t("sales.history.saleId"),
      },
      {
        accessorKey: "customer_name",
        cell: ({ getValue }) => (getValue() as string | null) ?? "—",
        header: t("customers.title"),
      },
      {
        accessorKey: "channel",
        cell: ({ row }) => (
          <Badge variant="outline">
            {row.original.channel === "online"
              ? t("sales.channel.online")
              : t("sales.channel.inStore")}
          </Badge>
        ),
        header: t("sales.history.channel"),
      },
      {
        accessorKey: "total_amount",
        cell: ({ row }) =>
          formatMoney(
            row.original.total_amount,
            parseCurrency(row.original.currency_code)
          ),
        header: t("common.total"),
      },
      {
        accessorKey: "paid_amount",
        cell: ({ row }) => {
          const { appliedAmount } = getSaleAmounts(row.original);
          return formatMoney(
            appliedAmount,
            parseCurrency(row.original.currency_code)
          );
        },
        header: t("pos.appliedAmount"),
      },
      {
        accessorKey: "balance_due",
        cell: ({ row }) => {
          const { balanceDue } = getSaleAmounts(row.original);
          return balanceDue > 0
            ? formatMoney(balanceDue, parseCurrency(row.original.currency_code))
            : "—";
        },
        header: t("pos.balanceDue"),
      },
      {
        cell: ({ row }) => {
          const status = saleStatus(row.original);
          const label = saleStatusLabel(status, t);
          return <Badge variant="secondary">{label}</Badge>;
        },
        enableSorting: false,
        header: t("common.status"),
        id: "status",
      },
      {
        cell: ({ row }) => (
          <Button
            onClick={() => setDetailSaleId(row.original.id)}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("common.view")}
          </Button>
        ),
        enableSorting: false,
        header: t("common.actions"),
        id: "actions",
      },
    ],
    [t]
  );

  return (
    <div className="mt-6">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle>{t("sales.tabs.history")}</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Select
              onValueChange={(value) =>
                setChannelFilter(value as ChannelFilter)
              }
              value={channelFilter}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("sales.filter.allChannels")}
                </SelectItem>
                <SelectItem value="in_store">
                  {t("sales.channel.inStore")}
                </SelectItem>
                <SelectItem value="online">
                  {t("sales.channel.online")}
                </SelectItem>
              </SelectContent>
            </Select>
            <Select
              onValueChange={(value) => setStatusFilter(value as StatusFilter)}
              value={statusFilter}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("sales.filter.allStatuses")}
                </SelectItem>
                <SelectItem value="paid">{t("sales.status.paid")}</SelectItem>
                <SelectItem value="partial">
                  {t("sales.status.partial")}
                </SelectItem>
                <SelectItem value="unpaid">
                  {t("sales.status.unpaid")}
                </SelectItem>
                <SelectItem value="returned">{t("pos.returned")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={filteredSales}
            getSearchText={(row) =>
              [row.id, row.customer_name ?? "", row.channel].join(" ")
            }
            searchPlaceholder={t("common.search")}
          />
        </CardContent>
      </Card>

      <SaleDetailDialog
        onChanged={async () => {
          await refresh();
          await onChanged();
        }}
        onOpenChange={(open) => {
          if (!open) {
            setDetailSaleId(null);
          }
        }}
        open={detailSaleId !== null}
        saleId={detailSaleId}
      />
    </div>
  );
}
