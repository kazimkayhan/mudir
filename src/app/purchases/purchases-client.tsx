"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import type { ProductRow } from "@/bridge/products";
import { listProducts } from "@/bridge/products";
import {
  listPurchasePayments,
  recordPurchasePayment,
} from "@/bridge/purchase-payments";
import type { PurchaseRow } from "@/bridge/purchases";
import {
  getPurchaseDetail,
  listPurchases,
  recordPurchase,
} from "@/bridge/purchases";
import type { SupplierRow } from "@/bridge/suppliers";
import {
  deleteSupplier,
  insertSupplier,
  listSuppliers,
  updateSupplier,
} from "@/bridge/suppliers";
import { PageTitle } from "@/components/app-icons";
import {
  BillCurrencyFields,
  PaymentCurrencyFields,
  SavedRateNote,
} from "@/components/currency-fields";
import { DataTable } from "@/components/data-table";
import type { ReceiveLineMeta } from "@/components/inventory/batch-receive-fields";
import { BatchReceiveFields } from "@/components/inventory/batch-receive-fields";
import { PageHeader } from "@/components/page-header";
import { PaymentMethodSelect } from "@/components/payment-method-select";
import { ProductCombobox } from "@/components/product-combobox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CurrencyCode } from "@/domain/money/currency";
import {
  convertMoney,
  lineAmount,
  needsUsdRate,
  parseCurrency,
  sumMoney,
} from "@/domain/money/currency";
import type { OpenDebt } from "@/hooks/use-debt-payment";
import { useDebtPayment } from "@/hooks/use-debt-payment";
import { useI18n } from "@/i18n/hooks";
import { toastSuccess, toastTranslatedError } from "@/lib/app-toast";
import { currencyLabel, formatDate, formatMoney } from "@/lib/format";
import { confirmAction } from "@/lib/native-dialog";
import { isMudirDesktop } from "@/lib/runtime";
import { translateError } from "@/lib/translate-error";

interface DraftLine {
  key: string;
  productId: string;
  qty: number;
  unitCost: number;
}

/** Draft total, and the paid-now amount (full total until the owner edits it). */
const draftPurchaseAmounts = (
  lines: { qty: number; unitCost: number }[],
  paidNow: number | null
) => {
  const draftTotal = sumMoney(
    lines.map((line) => lineAmount(line.qty, line.unitCost))
  );
  return {
    draftTotal,
    paidNowValue: Math.min(paidNow ?? draftTotal, draftTotal),
  };
};

/** Purchase total and how much of it was paid on delivery. */
function PaidNowSummary({
  currency,
  inputId,
  onPaidChange,
  paid,
  total,
}: {
  currency: CurrencyCode;
  inputId: string;
  onPaidChange: (amount: number) => void;
  paid: number;
  total: number;
}) {
  const { t } = useI18n();
  if (total <= 0) {
    return null;
  }
  return (
    <div className="mt-4 flex flex-wrap items-end gap-4">
      <p className="text-sm">
        {t("purchases.totalCost")}:{" "}
        <span className="font-semibold tabular-nums">
          {formatMoney(total, currency)}
        </span>
      </p>
      <Field className="w-auto">
        <Label htmlFor={inputId}>
          {t("purchases.paidNowIn", { currency: currencyLabel(currency) })}
        </Label>
        <NumberInput
          className="w-36"
          id={inputId}
          max={total}
          min={0}
          onValueChange={onPaidChange}
          step="any"
          value={paid}
        />
      </Field>
      {paid < total ? (
        <p className="text-sm text-amber-600">
          {t("purchases.owedToSupplier", {
            amount: formatMoney(sumMoney([total, -paid]), currency),
          })}
        </p>
      ) : null}
    </div>
  );
}

/** A supplier bill's unpaid balance, in the bill's currency. */
const billDebt = (
  purchase: { balance_due?: number; currency_code: string } | undefined
): OpenDebt | undefined =>
  purchase
    ? {
        balance: Number(purchase.balance_due ?? 0),
        currency: parseCurrency(purchase.currency_code),
      }
    : undefined;

/** Suggested line cost: the product's cost converted into the bill currency. */
const suggestedLineCost = (
  product: ProductRow | undefined,
  billCurrency: CurrencyCode,
  usdRate: number | null
): number => {
  if (!product) {
    return 0;
  }
  const from = parseCurrency(product.currency);
  if (needsUsdRate([from, billCurrency]) && usdRate === null) {
    return 0;
  }
  return convertMoney(product.cost_price, from, billCurrency, usdRate);
};

/** The supplier's usual currency, offered while the bill has no lines yet. */
const supplierStartCurrency = (
  suppliers: SupplierRow[],
  supplierId: string,
  hasLines: boolean
): CurrencyCode | null => {
  const usual = suppliers.find((s) => s.id === supplierId)?.currency;
  return usual && !hasLines ? parseCurrency(usual) : null;
};

const rateMissing = (needsRate: boolean, usdRate: number | null): boolean =>
  needsRate && usdRate === null;

/** Latest purchases, each in its bill's own currency. */
function RecentPurchasesList({
  onOpen,
  purchases,
}: {
  onOpen: (purchaseId: string) => void;
  purchases: PurchaseRow[];
}) {
  const { t } = useI18n();
  return (
    <ul className="divide-border divide-y">
      {purchases.length === 0 ? (
        <li className="text-muted-foreground px-4 py-6 text-sm">—</li>
      ) : (
        purchases.map((p) => (
          <li className="px-4 py-2 text-sm" key={p.id}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-mono text-xs opacity-70">
                  {p.id.slice(0, 10)}…
                </div>
                <div className="flex justify-between gap-4">
                  <span>{t("purchases.totalCost")}</span>
                  <span>
                    {formatMoney(
                      Number(p.total_cost),
                      parseCurrency(p.currency_code)
                    )}
                  </span>
                </div>
                <div className="text-muted-foreground text-xs">
                  {formatDate(p.created_at)}
                </div>
                {Number(p.balance_due) > 0 ? (
                  <div className="text-xs text-amber-600">
                    {t("purchases.balanceDue")}:{" "}
                    {formatMoney(
                      Number(p.balance_due),
                      parseCurrency(p.currency_code)
                    )}
                  </div>
                ) : null}
              </div>
              <Button
                onClick={() => onOpen(p.id)}
                size="sm"
                type="button"
                variant="outline"
              >
                {t("purchases.detail")}
              </Button>
            </div>
          </li>
        ))
      )}
    </ul>
  );
}

export function PurchasesClient() {
  const { t } = useI18n();
  const uid = useId();
  const supNameId = `${uid}-sup-name`;
  const supPhoneId = `${uid}-sup-phone`;
  const refId = `${uid}-ref`;
  const notesId = `${uid}-notes`;
  const lineProductId = `${uid}-line-product`;
  const lineQtyId = `${uid}-line-qty`;
  const lineCostId = `${uid}-line-cost`;
  const paidNowId = `${uid}-paid-now`;

  const supEditNameId = `${uid}-sup-edit-name`;
  const supEditPhoneId = `${uid}-sup-edit-phone`;
  const payAmountId = `${uid}-pay-amount`;
  const payDateId = `${uid}-pay-date`;
  const payRefId = `${uid}-pay-ref`;
  const payNotesId = `${uid}-pay-notes`;

  const [products, setProducts] = useState<ProductRow[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [receiveMeta, setReceiveMeta] = useState<
    Record<string, ReceiveLineMeta>
  >({});
  const [pickProduct, setPickProduct] = useState("");
  const [lineQty, setLineQty] = useState(1);
  // null = "paid in full"; the field follows the total until edited.
  const [paidNow, setPaidNow] = useState<number | null>(null);
  const [lineCost, setLineCost] = useState(0);
  // The supplier's bill currency; line costs and the debt are in it.
  const [purchaseCurrency, setPurchaseCurrency] = useState<CurrencyCode>("AFN");
  const [purchaseRate, setPurchaseRate] = useState<number | null>(null);
  const [newSupName, setNewSupName] = useState("");
  const [newSupPhone, setNewSupPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] =
    useState<Awaited<ReturnType<typeof getPurchaseDetail>>>(null);
  const [editSupplier, setEditSupplier] = useState<SupplierRow | null>(null);
  const [editSupName, setEditSupName] = useState("");
  const [editSupPhone, setEditSupPhone] = useState("");
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
  const [purchasePayments, setPurchasePayments] = useState<
    Awaited<ReturnType<typeof listPurchasePayments>>
  >([]);
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);

  const payment = useDebtPayment(billDebt(detail?.purchase));
  const {
    amount: paymentAmount,
    changeCurrency: onPaymentCurrencyChange,
    currency: paymentCurrency,
    needsRate: paymentNeedsRate,
    payableBalance,
    setAmount: setPaymentAmount,
    setUsdRate: setPaymentRate,
    usdRate: paymentRate,
  } = payment;

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [p, s, pur] = await Promise.all([
        listProducts(),
        listSuppliers(),
        listPurchases(50),
      ]);
      setProducts(p);
      setSuppliers(s);
      setPurchases(pur);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      setError(translateError(t, message));
    }
  }, [t]);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  const loadDetail = async (purchaseId: string) => {
    const [d, payments] = await Promise.all([
      getPurchaseDetail(purchaseId),
      listPurchasePayments(purchaseId),
    ]);
    setDetail(d);
    setPurchasePayments(payments);
    payment.startPaying(billDebt(d?.purchase));
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setPaymentReference("");
    setPaymentNotes("");
  };

  const openDetail = async (purchaseId: string) => {
    setDetailId(purchaseId);
    await loadDetail(purchaseId);
  };

  const submitPurchasePayment = async () => {
    if (!(detailId && detail?.purchase)) {
      return;
    }
    setError(null);
    setPaymentBusy(true);
    try {
      await recordPurchasePayment({
        amount: paymentAmount,
        currency: paymentCurrency,
        method: paymentMethod,
        notes: paymentNotes.trim() || undefined,
        paymentDate: `${paymentDate}T12:00:00.000Z`,
        purchaseId: detailId,
        reference: paymentReference.trim() || undefined,
        usdRate: payment.submitRate,
      });
      toastSuccess(t("purchases.toast.paymentRecorded"));
      await Promise.all([loadDetail(detailId), refresh()]);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toastTranslatedError(t, e);
      setError(translateError(t, message));
    } finally {
      setPaymentBusy(false);
    }
  };

  const addLine = () => {
    setError(null);
    if (!pickProduct) {
      setError(t("validation.productRequired"));
      return;
    }
    if (lineQty < 1 || !Number.isInteger(lineQty)) {
      setError(t("validation.qtyPositive"));
      return;
    }
    if (lineCost < 0 || Number.isNaN(lineCost)) {
      setError(t("validation.amountPositive"));
      return;
    }
    const key = crypto.randomUUID();
    setLines((prev) => [
      ...prev,
      {
        key,
        productId: pickProduct,
        qty: lineQty,
        unitCost: lineCost,
      },
    ]);
    setReceiveMeta((prev) => ({
      ...prev,
      [key]: {
        serialSlots: Array.from({ length: lineQty }, () => ({
          id: crypto.randomUUID(),
          value: "",
        })),
      },
    }));
    setPickProduct("");
    setLineQty(1);
    setLineCost(0);
  };

  const pickSupplier = (value: string) => {
    const nextId = value === "__none__" ? "" : value;
    setSupplierId(nextId);
    const start = supplierStartCurrency(suppliers, nextId, lines.length > 0);
    if (start) {
      setPurchaseCurrency(start);
    }
  };

  const productCurrency = (productId: string): CurrencyCode =>
    parseCurrency(products.find((entry) => entry.id === productId)?.currency);

  // Suggest the product's last purchase cost so the owner rarely types it.
  // The cost is kept in the product's currency, so it is converted to the
  // bill's currency; without a rate there is nothing honest to suggest.
  const pickProductForLine = (productId: string) => {
    setPickProduct(productId);
    setLineCost(
      suggestedLineCost(
        products.find((entry) => entry.id === productId),
        purchaseCurrency,
        purchaseRate
      )
    );
  };

  const { draftTotal, paidNowValue } = draftPurchaseAmounts(lines, paidNow);
  // Dollar bills, and dollar-priced products (their cost is converted), need
  // the day's rate.
  const purchaseNeedsRate = needsUsdRate([
    purchaseCurrency,
    ...[...lines.map((line) => line.productId), pickProduct]
      .filter(Boolean)
      .map(productCurrency),
  ]);
  const billCurrency = parseCurrency(detail?.purchase?.currency_code);

  const removeLine = (key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
    setReceiveMeta((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const addSupplier = async () => {
    setError(null);
    if (!newSupName.trim()) {
      setError(t("validation.supplierNameRequired"));
      return;
    }
    setBusy(true);
    try {
      await insertSupplier({
        name: newSupName.trim(),
        phone: newSupPhone.trim() || undefined,
      });
      setNewSupName("");
      setNewSupPhone("");
      toastSuccess(t("purchases.toast.supplierSaved"));
      await refresh();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toastTranslatedError(t, e);
      setError(translateError(t, message));
    } finally {
      setBusy(false);
    }
  };

  const openEditSupplier = (s: SupplierRow) => {
    setEditSupplier(s);
    setEditSupName(s.name);
    setEditSupPhone(s.phone ?? "");
    setSupplierDialogOpen(true);
  };

  const saveEditSupplier = async () => {
    if (!editSupplier) {
      return;
    }
    setError(null);
    if (!editSupName.trim()) {
      setError(t("validation.supplierNameRequired"));
      return;
    }
    setBusy(true);
    try {
      await updateSupplier({
        id: editSupplier.id,
        name: editSupName.trim(),
        phone: editSupPhone.trim() || undefined,
      });
      setSupplierDialogOpen(false);
      setEditSupplier(null);
      toastSuccess(t("purchases.toast.supplierSaved"));
      await refresh();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toastTranslatedError(t, e);
      setError(translateError(t, message));
    } finally {
      setBusy(false);
    }
  };

  const removeSupplier = async (s: SupplierRow) => {
    const ok = await confirmAction(
      t("purchases.deleteSupplierConfirm"),
      t("purchases.deleteSupplier")
    );
    if (!ok) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await deleteSupplier(s.id);
      if (supplierId === s.id) {
        setSupplierId("");
      }
      toastSuccess(t("purchases.toast.supplierDeleted"));
      await refresh();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toastTranslatedError(t, e);
      setError(translateError(t, message));
    } finally {
      setBusy(false);
    }
  };

  const supplierColumns: ColumnDef<SupplierRow>[] = [
    {
      accessorKey: "name",
      header: t("common.name"),
    },
    {
      accessorKey: "phone",
      cell: ({ getValue }) => {
        const phone = getValue() as string | null;
        return phone && phone.length > 0 ? phone : "—";
      },
      header: t("common.phone"),
    },
    {
      cell: ({ row }) => (
        <div className="flex gap-2">
          <Button
            disabled={!isMudirDesktop()}
            onClick={() => openEditSupplier(row.original)}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("common.edit")}
          </Button>
          <Button
            className="text-destructive"
            data-icon="inline-start"
            disabled={busy || !isMudirDesktop()}
            onClick={() => {
              removeSupplier(row.original).catch(() => undefined);
            }}
            size="sm"
            type="button"
            variant="ghost"
          >
            <Trash2 aria-hidden />
            {t("common.delete")}
          </Button>
        </div>
      ),
      enableSorting: false,
      header: t("common.actions"),
      id: "actions",
    },
  ];

  const submitPurchase = async () => {
    setError(null);
    if (lines.length === 0) {
      setError(t("validation.purchaseLinesRequired"));
      return;
    }
    if (rateMissing(purchaseNeedsRate, purchaseRate)) {
      setError(t("validation.exchangeRateRequired"));
      return;
    }
    setBusy(true);
    try {
      await recordPurchase({
        lines: lines.map((l) => {
          const product = products.find((p) => p.id === l.productId);
          const meta = receiveMeta[l.key];
          return {
            expiryDate: meta?.expiryDate,
            lotNumber: meta?.lotNumber,
            productId: l.productId,
            quantity: l.qty,
            serialNumbers:
              product?.tracking_mode === "serial"
                ? meta?.serialSlots.map((slot) => slot.value)
                : undefined,
            unitCost: l.unitCost,
          };
        }),
        amountPaidNow: paidNowValue,
        currency: purchaseCurrency,
        notes: notes.trim() || undefined,
        reference: reference.trim() || undefined,
        supplierId: supplierId || undefined,
        usdRate: purchaseNeedsRate ? purchaseRate : null,
      });
      setLines([]);
      setPaidNow(null);
      setReference("");
      setNotes("");
      toastSuccess(t("purchases.toast.recorded"));
      await refresh();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toastTranslatedError(t, e);
      setError(translateError(t, message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-6 pb-6">
      <PageHeader>
        <PageTitle href="/purchases">{t("purchases.title")}</PageTitle>
      </PageHeader>

      {isMudirDesktop() ? null : (
        <Alert className="mt-4">
          <AlertDescription>{t("common.db.tauriOnly")}</AlertDescription>
        </Alert>
      )}

      {error ? (
        <Alert className="mt-4" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>{t("purchases.record")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <Label htmlFor="purchases-purchases-supplier">
                {t("purchases.supplier")}
              </Label>
              <Select
                onValueChange={pickSupplier}
                value={supplierId || "__none__"}
              >
                <SelectTrigger
                  className="w-full"
                  id="purchases-purchases-supplier"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">—</SelectItem>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <Label htmlFor={refId}>{t("purchases.reference")}</Label>
              <Input
                dir="auto"
                id={refId}
                onChange={(e) => setReference(e.target.value)}
                value={reference}
              />
            </Field>
            <BillCurrencyFields
              locked={lines.length > 0}
              needsRate={purchaseNeedsRate}
              onCurrencyChange={setPurchaseCurrency}
              onRateChange={setPurchaseRate}
              rate={purchaseRate}
              value={purchaseCurrency}
            />
            <Field className="sm:col-span-2">
              <Label htmlFor={notesId}>{t("purchases.notes")}</Label>
              <Input
                dir="auto"
                id={notesId}
                onChange={(e) => setNotes(e.target.value)}
                value={notes}
              />
            </Field>
          </div>

          <div className="border-border mt-6 flex flex-wrap items-end gap-3 border-t pt-4">
            <Field className="w-auto">
              <Label htmlFor={lineProductId}>{t("inventory.product")}</Label>
              <ProductCombobox
                allowNone
                id={lineProductId}
                onValueChange={pickProductForLine}
                placeholder={t("nav.products")}
                products={products}
                triggerClassName="min-w-[12rem]"
                value={pickProduct}
              />
            </Field>
            <Field className="w-auto">
              <Label htmlFor={lineQtyId}>{t("purchases.qty")}</Label>
              <NumberInput
                className="w-20"
                id={lineQtyId}
                onValueChange={setLineQty}
                value={lineQty}
              />
            </Field>
            <Field className="w-auto">
              <Label htmlFor={lineCostId}>
                {t("purchases.unitCostIn", {
                  currency: currencyLabel(purchaseCurrency),
                })}
              </Label>
              <NumberInput
                className="w-28"
                id={lineCostId}
                onValueChange={setLineCost}
                step="any"
                value={lineCost}
              />
            </Field>
            <Button
              data-icon="inline-start"
              onClick={addLine}
              type="button"
              variant="outline"
            >
              <Plus aria-hidden />
              {t("purchases.addLine")}
            </Button>
          </div>

          <Card className="mt-4 shadow-none">
            <CardContent className="space-y-2 p-0 pt-0">
              {lines.length === 0 ? (
                <p className="text-muted-foreground px-4 py-2 text-sm">—</p>
              ) : (
                lines.map((l) => {
                  const product = products.find((p) => p.id === l.productId);
                  const name = product?.name ?? l.productId;
                  const meta = receiveMeta[l.key] ?? { serialSlots: [] };
                  return (
                    <Card className="mx-4 shadow-none" key={l.key}>
                      <CardContent className="space-y-3 p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            className="text-primary underline-offset-4 hover:underline"
                            href="/products"
                          >
                            {name}
                          </Link>
                          <span>
                            {l.qty} ×{" "}
                            {formatMoney(l.unitCost, purchaseCurrency)}
                          </span>
                          <Button
                            className="text-destructive h-auto px-0"
                            onClick={() => removeLine(l.key)}
                            size="sm"
                            type="button"
                            variant="link"
                          >
                            {t("common.delete")}
                          </Button>
                        </div>
                        {product ? (
                          <BatchReceiveFields
                            meta={meta}
                            onChange={(next) =>
                              setReceiveMeta((prev) => ({
                                ...prev,
                                [l.key]: next,
                              }))
                            }
                            product={product}
                          />
                        ) : null}
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </CardContent>
          </Card>

          <PaidNowSummary
            currency={purchaseCurrency}
            inputId={paidNowId}
            onPaidChange={setPaidNow}
            paid={paidNowValue}
            total={draftTotal}
          />

          <Button
            className="mt-4"
            disabled={busy || lines.length === 0 || !isMudirDesktop()}
            onClick={() => {
              submitPurchase().catch(() => undefined);
            }}
            type="button"
          >
            {busy ? t("common.loading") : t("purchases.submit")}
          </Button>
        </CardContent>
      </Card>

      <Card className="mt-10">
        <CardHeader>
          <CardTitle>{t("purchases.recent")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <RecentPurchasesList
            onOpen={(purchaseId) => {
              openDetail(purchaseId).catch(() => undefined);
            }}
            purchases={purchases}
          />
        </CardContent>
      </Card>
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>{t("purchases.newSupplier")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-end gap-3">
            <Field className="min-w-40">
              <Label htmlFor={supNameId}>{t("common.name")}</Label>
              <Input
                dir="auto"
                id={supNameId}
                onChange={(e) => setNewSupName(e.target.value)}
                value={newSupName}
              />
            </Field>
            <Field className="min-w-40">
              <Label htmlFor={supPhoneId}>{t("common.phone")}</Label>
              <Input
                dir="auto"
                id={supPhoneId}
                onChange={(e) => setNewSupPhone(e.target.value)}
                value={newSupPhone}
              />
            </Field>
            <Button
              data-icon="inline-start"
              disabled={busy || !newSupName.trim() || !isMudirDesktop()}
              onClick={() => {
                addSupplier().catch(() => undefined);
              }}
              type="button"
            >
              <Plus aria-hidden />
              {t("purchases.saveSupplier")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>{t("purchases.suppliers")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={supplierColumns}
            data={suppliers}
            getSearchText={(supplier) =>
              [supplier.name, supplier.phone ?? ""].join(" ")
            }
          />
        </CardContent>
      </Card>

      <Dialog onOpenChange={setSupplierDialogOpen} open={supplierDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("purchases.editSupplier")}</DialogTitle>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <Label htmlFor={supEditNameId}>{t("common.name")}</Label>
              <Input
                dir="auto"
                id={supEditNameId}
                onChange={(e) => setEditSupName(e.target.value)}
                value={editSupName}
              />
            </Field>
            <Field>
              <Label htmlFor={supEditPhoneId}>{t("common.phone")}</Label>
              <Input
                dir="auto"
                id={supEditPhoneId}
                onChange={(e) => setEditSupPhone(e.target.value)}
                value={editSupPhone}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button
              onClick={() => setSupplierDialogOpen(false)}
              type="button"
              variant="outline"
            >
              {t("common.cancel")}
            </Button>
            <Button
              disabled={busy || !editSupName.trim()}
              onClick={() => {
                saveEditSupplier().catch(() => undefined);
              }}
              type="button"
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={() => setDetailId(null)} open={detailId !== null}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("purchases.detail")}</DialogTitle>
          </DialogHeader>
          {detail?.purchase ? (
            <div className="space-y-4 text-sm">
              <div className="space-y-1">
                <p>
                  {t("purchases.supplier")}:{" "}
                  {detail.purchase.supplier_name ?? "—"}
                </p>
                <p>
                  {t("purchases.reference")}: {detail.purchase.reference ?? "—"}
                </p>
                <p>
                  {t("purchases.totalCost")}:{" "}
                  {formatMoney(
                    Number(detail.purchase.total_cost),
                    billCurrency
                  )}
                </p>
                <SavedRateNote
                  className="text-muted-foreground"
                  rate={detail.purchase.usd_rate}
                />
                <p>
                  {t("purchases.amountPaid")}:{" "}
                  {formatMoney(
                    Number(detail.purchase.amount_paid),
                    billCurrency
                  )}
                </p>
                <p>
                  {t("purchases.balanceDue")}:{" "}
                  {formatMoney(
                    Number(detail.purchase.balance_due),
                    billCurrency
                  )}
                </p>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("nav.products")}</TableHead>
                    <TableHead>{t("purchases.qty")}</TableHead>
                    <TableHead>{t("purchases.unitCost")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.lines.map((line) => (
                    <TableRow key={line.id}>
                      <TableCell>
                        <Link
                          className="text-primary underline-offset-4 hover:underline"
                          href="/products"
                        >
                          {line.product_name ?? line.product_id}
                        </Link>
                      </TableCell>
                      <TableCell>{line.quantity}</TableCell>
                      <TableCell>
                        {formatMoney(line.unit_cost, billCurrency)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {purchasePayments.length > 0 ? (
                <div className="space-y-2">
                  <p className="font-medium">{t("purchases.paymentHistory")}</p>
                  <ul className="divide-border divide-y rounded-md border">
                    {purchasePayments.map((paid) => (
                      <li
                        className="flex justify-between gap-2 px-3 py-2"
                        key={paid.id}
                      >
                        <span>{formatDate(paid.payment_date)}</span>
                        <span>
                          {formatMoney(
                            paid.amount,
                            parseCurrency(paid.currency_code)
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {Number(detail.purchase.balance_due) > 0 ? (
                <div className="space-y-3 rounded-md border p-3">
                  <p className="font-medium">{t("purchases.recordPayment")}</p>
                  <FieldGroup>
                    <PaymentCurrencyFields
                      currency={paymentCurrency}
                      needsRate={paymentNeedsRate}
                      onCurrencyChange={onPaymentCurrencyChange}
                      onRateChange={setPaymentRate}
                      rate={paymentRate}
                    />
                    <Field>
                      <Label htmlFor={payAmountId}>
                        {t("purchases.paymentAmountIn", {
                          currency: currencyLabel(paymentCurrency),
                        })}
                      </Label>
                      <NumberInput
                        id={payAmountId}
                        max={payableBalance}
                        min={0}
                        onValueChange={(value) => setPaymentAmount(value ?? 0)}
                        value={paymentAmount}
                      />
                    </Field>
                    <Field>
                      <Label htmlFor={payDateId}>
                        {t("purchases.paymentDate")}
                      </Label>
                      <Input
                        id={payDateId}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        type="date"
                        value={paymentDate}
                      />
                    </Field>
                    <Field>
                      <Label htmlFor="purchases-paymentMethod">
                        {t("purchases.paymentMethod")}
                      </Label>
                      <PaymentMethodSelect
                        id="purchases-paymentMethod"
                        onValueChange={setPaymentMethod}
                        value={paymentMethod}
                      />
                    </Field>
                    <Field>
                      <Label htmlFor={payRefId}>
                        {t("payments.reference")}
                      </Label>
                      <Input
                        dir="auto"
                        id={payRefId}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        value={paymentReference}
                      />
                    </Field>
                    <Field>
                      <Label htmlFor={payNotesId}>{t("payments.notes")}</Label>
                      <Input
                        dir="auto"
                        id={payNotesId}
                        onChange={(e) => setPaymentNotes(e.target.value)}
                        value={paymentNotes}
                      />
                    </Field>
                  </FieldGroup>
                  <Button
                    disabled={
                      paymentBusy ||
                      paymentAmount <= 0 ||
                      payableBalance === undefined ||
                      paymentAmount > payableBalance ||
                      !isMudirDesktop()
                    }
                    onClick={() => {
                      submitPurchasePayment().catch(() => undefined);
                    }}
                    type="button"
                  >
                    {paymentBusy
                      ? t("common.loading")
                      : t("purchases.recordPayment")}
                  </Button>
                </div>
              ) : null}
              <Button asChild type="button" variant="outline">
                <Link href="/inventory">{t("nav.inventory")}</Link>
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              {t("common.loading")}
            </p>
          )}
          <DialogFooter>
            <Button
              onClick={() => setDetailId(null)}
              type="button"
              variant="outline"
            >
              {t("common.cancel")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
