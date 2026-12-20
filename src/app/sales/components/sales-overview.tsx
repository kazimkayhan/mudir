"use client";

import { ClipboardList, ShoppingCart, TrendingUp, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { MoneyByCurrency } from "@/domain/money/currency";
import { useI18n } from "@/i18n/hooks";
import { formatMoney, formatMoneyByCurrency } from "@/lib/format";

export interface SalesOverviewData {
  arOutstanding: MoneyByCurrency;
  inStoreToday: number;
  onlineToday: number;
  pendingOrders: number;
}

interface SalesOverviewProps {
  data: SalesOverviewData;
  loading: boolean;
  onSelectTab: (tab: "checkout" | "history" | "orders") => void;
}

function OverviewCard({
  icon,
  loading,
  onClick,
  title,
  value,
}: {
  icon: React.ReactNode;
  loading: boolean;
  onClick?: () => void;
  title: string;
  value: string;
}) {
  const content = (
    <Card
      className={
        onClick
          ? "hover:bg-muted/40 cursor-pointer transition-colors"
          : undefined
      }
    >
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-7 w-24" />
        ) : (
          <span className="text-lg font-semibold">{value}</span>
        )}
      </CardContent>
    </Card>
  );

  if (onClick) {
    return (
      <button className="w-full text-start" onClick={onClick} type="button">
        {content}
      </button>
    );
  }

  return content;
}

export function SalesOverview({
  data,
  loading,
  onSelectTab,
}: SalesOverviewProps) {
  const { t } = useI18n();

  return (
    <section className="mt-6">
      <h2 className="text-muted-foreground mb-3 text-sm font-medium">
        {t("sales.overview.title")}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OverviewCard
          icon={<ShoppingCart aria-hidden className="text-primary size-4" />}
          loading={loading}
          onClick={() => onSelectTab("checkout")}
          title={t("sales.overview.inStoreToday")}
          value={formatMoney(data.inStoreToday)}
        />
        <OverviewCard
          icon={<TrendingUp aria-hidden className="text-primary size-4" />}
          loading={loading}
          onClick={() => onSelectTab("history")}
          title={t("sales.overview.onlineToday")}
          value={formatMoney(data.onlineToday)}
        />
        <OverviewCard
          icon={<ClipboardList aria-hidden className="size-4 text-amber-600" />}
          loading={loading}
          onClick={() => onSelectTab("orders")}
          title={t("sales.overview.pendingOrders")}
          value={String(data.pendingOrders)}
        />
        <OverviewCard
          icon={<Users aria-hidden className="text-primary size-4" />}
          loading={loading}
          onClick={() => onSelectTab("history")}
          title={t("sales.overview.arOutstanding")}
          value={formatMoneyByCurrency(data.arOutstanding, formatMoney)}
        />
      </div>
    </section>
  );
}
