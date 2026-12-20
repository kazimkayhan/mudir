"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Check, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { listCustomers } from "@/bridge/customers";
import type { OnlineOrderRow, OrderSource } from "@/bridge/orders";
import {
  createOnlineOrder,
  fulfillOnlineOrder,
  listOnlineOrders,
  updateOrderStatus,
} from "@/bridge/orders";
import type { ProductRow } from "@/bridge/products";
import { listProducts } from "@/bridge/products";
import { UsdRateField } from "@/components/currency-fields";
import { DataTable } from "@/components/data-table";
import { ProductCombobox } from "@/components/product-combobox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { parseCurrency } from "@/domain/money/currency";
import type { TranslationKey } from "@/i18n";
import { useI18n } from "@/i18n/hooks";
import { toastSuccess, toastTranslatedError } from "@/lib/app-toast";
import { currencyLabel, formatDate, formatMoney } from "@/lib/format";

function orderStatusLabel(
  status: string,
  t: (key: TranslationKey) => string
): string {
  const key = `orders.status.${status}` as TranslationKey;
  const translated = t(key);
  return translated === key ? status : translated;
}

interface SalesOrdersTabProps {
  onChanged: () => Promise<void>;
}

export function SalesOrdersTab({ onChanged }: SalesOrdersTabProps) {
  const { t } = useI18n();
  const [orders, setOrders] = useState<OnlineOrderRow[]>([]);
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>(
    []
  );
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [source, setSource] = useState<OrderSource>("phone");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState(0);
  const [price, setPrice] = useState(0);
  const [usdRate, setUsdRate] = useState<number | null>(null);
  // An order is priced in its product's own currency.
  const orderCurrency = parseCurrency(
    products.find((row) => row.id === productId)?.currency
  );

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [orderRows, customerRows, productRows] = await Promise.all([
        listOnlineOrders(),
        listCustomers(),
        listProducts(),
      ]);
      setOrders(orderRows);
      setCustomers(customerRows.map((row) => ({ id: row.id, name: row.name })));
      setProducts(productRows);
    } catch (loadError: unknown) {
      setError(
        loadError instanceof Error ? loadError.message : String(loadError)
      );
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  useEffect(() => {
    const product = products.find((row) => row.id === productId);
    if (product) {
      setPrice(product.sale_price);
    }
  }, [productId, products]);

  const createOrder = async () => {
    if (!(customerId && productId)) {
      return;
    }
    if (orderCurrency === "USD" && usdRate === null) {
      setError(t("validation.exchangeRateRequired"));
      return;
    }
    try {
      await createOnlineOrder({
        currency: orderCurrency,
        customerId,
        items: [{ productId, quantity: qty, unitPrice: price }],
        source,
        usdRate: orderCurrency === "USD" ? usdRate : null,
      });
      setCustomerId("");
      setProductId("");
      toastSuccess(t("orders.toast.created"));
      await refresh();
      await onChanged();
    } catch (loadError: unknown) {
      toastTranslatedError(t, loadError);
      setError(
        loadError instanceof Error ? loadError.message : String(loadError)
      );
    }
  };

  const columns = useMemo<ColumnDef<OnlineOrderRow>[]>(
    () => [
      {
        accessorKey: "customer_name",
        cell: ({ row }) =>
          row.original.customer_name ?? row.original.customer_id,
        header: t("customers.title"),
      },
      {
        accessorKey: "status",
        cell: ({ row }) => (
          <Badge variant="outline">
            {orderStatusLabel(row.original.status, t)}
          </Badge>
        ),
        header: t("common.status"),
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
        accessorKey: "created_at",
        cell: ({ getValue }) => formatDate(getValue() as string),
        header: t("inventory.col.date"),
      },
      {
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-2">
            {row.original.status === "pending" ? (
              <Button
                onClick={() =>
                  updateOrderStatus(row.original.id, "confirmed")
                    .then(async () => {
                      toastSuccess(t("orders.toast.updated"));
                      await refresh();
                    })
                    .catch((loadError: unknown) =>
                      toastTranslatedError(t, loadError)
                    )
                }
                size="sm"
                type="button"
                variant="outline"
              >
                {t("orders.status.confirmed")}
              </Button>
            ) : null}
            {row.original.status !== "completed" &&
            row.original.status !== "cancelled" ? (
              <>
                <Button
                  data-icon="inline-start"
                  onClick={() =>
                    fulfillOnlineOrder(row.original.id)
                      .then(async () => {
                        toastSuccess(t("orders.toast.updated"));
                        await refresh();
                        await onChanged();
                      })
                      .catch((loadError: unknown) =>
                        toastTranslatedError(t, loadError)
                      )
                  }
                  size="sm"
                  type="button"
                >
                  <Check aria-hidden />
                  {t("orders.fulfill")}
                </Button>
                <Button
                  onClick={() =>
                    updateOrderStatus(row.original.id, "cancelled")
                      .then(async () => {
                        toastSuccess(t("orders.toast.updated"));
                        await refresh();
                        await onChanged();
                      })
                      .catch((loadError: unknown) =>
                        toastTranslatedError(t, loadError)
                      )
                  }
                  size="sm"
                  type="button"
                  variant="destructive"
                >
                  {t("orders.cancel")}
                </Button>
              </>
            ) : null}
          </div>
        ),
        enableSorting: false,
        header: t("common.actions"),
        id: "actions",
      },
    ],
    [onChanged, refresh, t]
  );

  return (
    <div className="mt-6 space-y-4">
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("orders.new")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field>
            <Label htmlFor="sales-orders-tab-customers-title">
              {t("customers.title")}
            </Label>
            <Select onValueChange={setCustomerId} value={customerId}>
              <SelectTrigger id="sales-orders-tab-customers-title">
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                {customers.map((customer) => (
                  <SelectItem key={customer.id} value={customer.id}>
                    {customer.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <Label htmlFor="sales-orders-tab-orders-sourceLabel">
              {t("orders.sourceLabel")}
            </Label>
            <Select
              onValueChange={(value) => setSource(value as OrderSource)}
              value={source}
            >
              <SelectTrigger id="sales-orders-tab-orders-sourceLabel">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="phone">
                  {t("orders.source.phone")}
                </SelectItem>
                <SelectItem value="whatsapp">
                  {t("orders.source.whatsapp")}
                </SelectItem>
                <SelectItem value="web">{t("orders.source.web")}</SelectItem>
                <SelectItem value="other">
                  {t("orders.source.other")}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <Label htmlFor="orders-product">{t("nav.products")}</Label>
            <ProductCombobox
              id="orders-product"
              onValueChange={setProductId}
              products={products}
              value={productId}
            />
          </Field>
          <div className="flex gap-4">
            <Field className="min-w-0 flex-1">
              <Label htmlFor="sales-orders-tab-common-qty">
                {t("common.qty")}
              </Label>
              <NumberInput
                id="sales-orders-tab-common-qty"
                onValueChange={setQty}
                value={qty}
              />
            </Field>
            <Field className="min-w-0 flex-1">
              <Label htmlFor="sales-orders-tab-products-salePrice">
                {t("pos.unitPriceIn", {
                  currency: currencyLabel(orderCurrency),
                })}
              </Label>
              <NumberInput
                id="sales-orders-tab-products-salePrice"
                onValueChange={setPrice}
                value={price}
              />
            </Field>
          </div>
          {orderCurrency === "USD" ? (
            <UsdRateField onValueChange={setUsdRate} value={usdRate} />
          ) : null}
          <Button
            className="sm:col-span-2"
            data-icon="inline-start"
            onClick={() => {
              createOrder().catch(() => undefined);
            }}
            type="button"
          >
            <Plus aria-hidden />
            {t("orders.new")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("orders.title")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={orders}
            getSearchText={(order) =>
              [
                order.customer_name ?? order.customer_id,
                orderStatusLabel(order.status, t),
              ].join(" ")
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
