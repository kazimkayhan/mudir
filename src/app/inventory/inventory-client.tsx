"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import type { StockMovementListRow } from "@/bridge/inventory";
import { listStockMovements, recordStockCount } from "@/bridge/inventory";
import type { ProductRow } from "@/bridge/products";
import { listProducts } from "@/bridge/products";
import { PageTitle } from "@/components/app-icons";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
import { ProductCombobox } from "@/components/product-combobox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import { useI18n } from "@/i18n/hooks";
import { toastSuccess, toastTranslatedError } from "@/lib/app-toast";
import { formatDate, formatNumber } from "@/lib/format";
import { isMudirDesktop } from "@/lib/runtime";
import { translateError } from "@/lib/translate-error";

const MOVEMENT_TYPE_KEYS = {
  adjustment: "inventory.type.adjustment",
  opening: "inventory.type.opening",
  purchase: "inventory.type.purchase",
  return: "inventory.type.return",
  sale: "inventory.type.sale",
} as const;

export function InventoryClient() {
  const { t } = useI18n();
  const uid = useId();
  const recordHeadingId = `${uid}-record`;
  const historyHeadingId = `${uid}-history`;
  const productFieldId = `${uid}-product`;
  const qtyFieldId = `${uid}-qty`;

  const [movements, setMovements] = useState<StockMovementListRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoadError(null);
    try {
      const [m, p] = await Promise.all([
        listStockMovements(200),
        listProducts(),
      ]);
      setMovements(m);
      setProducts(p);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      setLoadError(translateError(t, message));
    }
  }, [t]);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  const [productId, setProductId] = useState("");
  const [countedQty, setCountedQty] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const selectedProduct = products.find((product) => product.id === productId);
  const currentQty = selectedProduct?.on_hand_qty ?? 0;
  const difference = countedQty === null ? 0 : countedQty - currentQty;

  const selectProduct = (id: string) => {
    setProductId(id);
    setCountedQty(null);
  };

  const saveCount = async () => {
    if (!productId || countedQty === null) {
      return;
    }
    setLoadError(null);
    setSaving(true);
    try {
      await recordStockCount({
        counted_qty: countedQty,
        product_id: productId,
      });
      setCountedQty(null);
      await refresh();
      toastSuccess(t("inventory.toast.movementApplied"));
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toastTranslatedError(t, e);
      setLoadError(translateError(t, message));
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo<ColumnDef<StockMovementListRow>[]>(
    () => [
      {
        accessorKey: "created_at",
        cell: ({ getValue }) => {
          try {
            return formatDate(getValue() as string);
          } catch {
            return String(getValue());
          }
        },
        header: t("inventory.col.date"),
        sortingFn: "alphanumeric",
      },
      {
        accessorKey: "product_name",
        cell: ({ row }) =>
          row.original.product_name ?? row.original.product_id.slice(0, 8),
        header: t("inventory.col.product"),
      },
      {
        accessorKey: "type",
        cell: ({ getValue }) => {
          const type = getValue() as keyof typeof MOVEMENT_TYPE_KEYS;
          return type in MOVEMENT_TYPE_KEYS
            ? t(MOVEMENT_TYPE_KEYS[type])
            : String(getValue());
        },
        header: t("inventory.col.type"),
      },
      { accessorKey: "quantity_delta", header: t("inventory.col.delta") },
      {
        accessorKey: "ref_id",
        cell: ({ getValue }) => (
          <span className="font-mono text-xs">{getValue() as string}</span>
        ),
        header: t("purchases.reference"),
      },
    ],
    [t]
  );

  return (
    <main className="mx-auto max-w-5xl px-6 pb-6">
      <PageHeader>
        <PageTitle href="/inventory">{t("inventory.title")}</PageTitle>
      </PageHeader>

      {isMudirDesktop() ? null : (
        <Alert className="mt-4">
          <AlertDescription>{t("common.db.tauriOnly")}</AlertDescription>
        </Alert>
      )}

      {loadError ? (
        <Alert className="mt-4" variant="destructive">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="mt-8">
        <CardHeader>
          <CardTitle id={recordHeadingId}>{t("inventory.record")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground mb-4 text-sm leading-relaxed">
            {t("inventory.countHelp")}{" "}
            <Link className="text-primary underline" href="/purchases">
              {t("nav.purchases")}
            </Link>
            {" · "}
            <Link className="text-primary underline" href="/sales?tab=checkout">
              {t("nav.sales")}
            </Link>
          </p>
          <FieldGroup>
            <Field>
              <Label htmlFor={productFieldId}>{t("inventory.product")}</Label>
              <ProductCombobox
                allowNone
                id={productFieldId}
                onValueChange={selectProduct}
                products={products}
                showStock
                value={productId}
              />
            </Field>

            {selectedProduct ? (
              <Field>
                <Label htmlFor={qtyFieldId}>{t("inventory.countedQty")}</Label>
                <NumberInput
                  className="max-w-xs"
                  id={qtyFieldId}
                  min={0}
                  onValueChange={setCountedQty}
                  step={1}
                  value={countedQty ?? currentQty}
                />
                <p className="text-muted-foreground text-sm">
                  {t("inventory.inSystem", {
                    qty: formatNumber(currentQty),
                  })}
                  {difference === 0
                    ? null
                    : ` · ${t("inventory.difference", {
                        qty: `${difference > 0 ? "+" : "−"}${formatNumber(Math.abs(difference))}`,
                      })}`}
                </p>
              </Field>
            ) : null}

            <div className="flex gap-2">
              <Button
                disabled={saving || !selectedProduct || difference === 0}
                onClick={() => {
                  saveCount().catch(() => undefined);
                }}
                type="button"
              >
                {saving ? t("common.loading") : t("inventory.apply")}
              </Button>
              <Button
                data-icon="inline-start"
                onClick={() => {
                  refresh().catch(() => undefined);
                }}
                type="button"
                variant="outline"
              >
                <RefreshCw aria-hidden />
                {t("common.refresh")}
              </Button>
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card className="mt-10">
        <CardHeader>
          <CardTitle id={historyHeadingId}>{t("inventory.history")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={movements}
            getSearchText={(movement) =>
              [
                movement.product_name ?? movement.product_id,
                movement.type,
                movement.ref_id,
              ].join(" ")
            }
            tableClassName="min-w-[640px]"
          />
        </CardContent>
      </Card>
    </main>
  );
}
