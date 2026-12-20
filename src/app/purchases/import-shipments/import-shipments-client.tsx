"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import type { ImportShipmentRow } from "@/bridge/import-shipments";
import {
  getImportShipment,
  insertImportShipment,
  listImportShipments,
  shipmentTotalCosts,
  updateImportShipmentCosts,
} from "@/bridge/import-shipments";
import type { ProductRow } from "@/bridge/products";
import { listProducts } from "@/bridge/products";
import { recordPurchase } from "@/bridge/purchases";
import type { SupplierRow } from "@/bridge/suppliers";
import { listSuppliers } from "@/bridge/suppliers";
import { PageTitle } from "@/components/app-icons";
import { BillCurrencyFields } from "@/components/currency-fields";
import { ProductCombobox } from "@/components/product-combobox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { needsUsdRate, parseCurrency, sumMoney } from "@/domain/money/currency";
import type { TranslationKey } from "@/i18n";
import { useI18n } from "@/i18n/hooks";
import { toastSuccess, toastTranslatedError } from "@/lib/app-toast";
import { currencyLabel, formatMoney } from "@/lib/format";
import { isMudirDesktop } from "@/lib/runtime";
import { translateError } from "@/lib/translate-error";

interface DraftLine {
  key: string;
  productId: string;
  qty: number;
  unitCost: number;
}

function shipmentStatusLabel(
  status: string,
  t: (key: TranslationKey) => string
): string {
  const key = `importShipments.status.${status}` as TranslationKey;
  const translated = t(key);
  return translated === key ? status : translated;
}

export function ImportShipmentsClient() {
  const { t } = useI18n();
  const uid = useId();
  const refId = `${uid}-ref`;
  const supplierIdField = `${uid}-supplier`;

  const [rows, setRows] = useState<ImportShipmentRow[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [newOpen, setNewOpen] = useState(false);
  const [newRef, setNewRef] = useState("");
  const [newSupplierId, setNewSupplierId] = useState("");

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ImportShipmentRow | null>(null);
  const [freightCost, setFreightCost] = useState(0);
  const [insuranceCost, setInsuranceCost] = useState(0);
  const [customsDuty, setCustomsDuty] = useState(0);
  const [clearanceFees, setClearanceFees] = useState(0);
  const [otherCosts, setOtherCosts] = useState(0);

  const [lines, setLines] = useState<DraftLine[]>([]);
  const [pickProduct, setPickProduct] = useState("");
  const [lineQty, setLineQty] = useState(1);
  const [lineCost, setLineCost] = useState(0);
  // Currency of the supplier's bill for the received goods; the shipment's
  // own costs (freight, customs…) stay in the shipment currency.
  const [billCurrency, setBillCurrency] = useState<CurrencyCode>("AFN");
  const [billRate, setBillRate] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [shipments, sups, prods] = await Promise.all([
        listImportShipments(),
        listSuppliers(),
        listProducts(),
      ]);
      setRows(shipments);
      setSuppliers(sups);
      setProducts(prods);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      setError(translateError(t, message));
    }
  }, [t]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const openDetail = async (id: string) => {
    setDetailId(id);
    const row = await getImportShipment(id);
    if (!row) {
      return;
    }
    setDetail(row);
    setFreightCost(row.freight_cost);
    setInsuranceCost(row.insurance_cost);
    setCustomsDuty(row.customs_duty);
    setClearanceFees(row.clearance_fees);
    setOtherCosts(row.other_costs);
    setLines([]);
    setPickProduct("");
    setLineQty(1);
    setLineCost(0);
    setBillRate(null);
  };

  const createShipment = async () => {
    if (!newRef.trim()) {
      setError(t("importShipments.referenceRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await insertImportShipment({
        reference: newRef.trim(),
        ...(newSupplierId ? { supplierId: newSupplierId } : {}),
      });
      setNewOpen(false);
      setNewRef("");
      setNewSupplierId("");
      toastSuccess(t("importShipments.toast.created"));
      await load();
    } catch (e: unknown) {
      toastTranslatedError(t, e);
      const message = e instanceof Error ? e.message : String(e);
      setError(translateError(t, message));
    } finally {
      setBusy(false);
    }
  };

  const saveCosts = async () => {
    if (!detailId) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateImportShipmentCosts(detailId, {
        clearanceFees,
        customsDuty,
        freightCost,
        insuranceCost,
        otherCosts,
      });
      toastSuccess(t("importShipments.toast.costsSaved"));
      await openDetail(detailId);
      await load();
    } catch (e: unknown) {
      toastTranslatedError(t, e);
      const message = e instanceof Error ? e.message : String(e);
      setError(translateError(t, message));
    } finally {
      setBusy(false);
    }
  };

  const addLine = () => {
    if (!(pickProduct && lineQty > 0)) {
      return;
    }
    setLines((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        productId: pickProduct,
        qty: lineQty,
        unitCost: lineCost,
      },
    ]);
    setPickProduct("");
    setLineQty(1);
    setLineCost(0);
  };

  const receiveStock = async () => {
    if (!detailId || lines.length === 0) {
      setError(t("validation.purchaseLinesRequired"));
      return;
    }
    if (receiveNeedsRate && billRate === null) {
      setError(t("validation.exchangeRateRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await recordPurchase({
        currency: billCurrency,
        importShipmentId: detailId,
        usdRate: receiveNeedsRate ? billRate : null,
        lines: lines.map((line) => ({
          productId: line.productId,
          quantity: line.qty,
          unitCost: line.unitCost,
        })),
        ...(detail?.supplier_id ? { supplierId: detail.supplier_id } : {}),
        reference: detail?.reference,
      });
      toastSuccess(t("importShipments.toast.received"));
      setDetailId(null);
      setDetail(null);
      await load();
    } catch (e: unknown) {
      toastTranslatedError(t, e);
      const message = e instanceof Error ? e.message : String(e);
      setError(translateError(t, message));
    } finally {
      setBusy(false);
    }
  };

  const overheadPreview = sumMoney([
    freightCost,
    insuranceCost,
    customsDuty,
    clearanceFees,
    otherCosts,
  ]);
  const shipmentCurrency = parseCurrency(detail?.currency_code);
  const productCurrency = (productId: string): CurrencyCode =>
    parseCurrency(products.find((p) => p.id === productId)?.currency);
  // Overhead is converted into the bill currency and product costs into each
  // product's currency, so any dollar on either side needs the day's rate.
  const receiveNeedsRate = needsUsdRate([
    billCurrency,
    shipmentCurrency,
    ...lines.map((line) => productCurrency(line.productId)),
  ]);

  return (
    <main className="mx-auto max-w-5xl px-6 pb-6">
      <PageHeaderActions onNew={() => setNewOpen(true)} t={t} />

      {error ? (
        <Alert className="mt-4" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Table className="mt-4">
        <TableHeader>
          <TableRow>
            <TableHead>{t("common.status")}</TableHead>
            <TableHead>{t("importShipments.reference")}</TableHead>
            <TableHead>{t("suppliers.title")}</TableHead>
            <TableHead>{t("importShipments.overhead")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                className="text-muted-foreground py-8 text-center"
                colSpan={4}
              >
                {t("common.empty")}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow
                className="cursor-pointer"
                key={row.id}
                onClick={() => openDetail(row.id).catch(() => undefined)}
              >
                <TableCell>
                  <Badge variant="outline">
                    {shipmentStatusLabel(row.status, t)}
                  </Badge>
                </TableCell>
                <TableCell>{row.reference}</TableCell>
                <TableCell>{row.supplier_name ?? "—"}</TableCell>
                <TableCell>
                  {formatMoney(
                    shipmentTotalCosts(row),
                    parseCurrency(row.currency_code)
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Dialog onOpenChange={setNewOpen} open={newOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("importShipments.new")}</DialogTitle>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <Label htmlFor={refId}>{t("importShipments.reference")}</Label>
              <Input
                id={refId}
                onChange={(e) => setNewRef(e.target.value)}
                value={newRef}
              />
            </Field>
            <Field>
              <Label htmlFor={supplierIdField}>{t("suppliers.title")}</Label>
              <Select onValueChange={setNewSupplierId} value={newSupplierId}>
                <SelectTrigger id={supplierIdField}>
                  <SelectValue placeholder={t("common.none")} />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button disabled={busy} onClick={createShipment} type="button">
              {busy ? t("common.loading") : t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setDetailId(null);
            setDetail(null);
          }
        }}
        open={Boolean(detailId)}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {detail?.reference ?? t("importShipments.title")}
            </DialogTitle>
          </DialogHeader>

          {detail ? (
            <div className="grid gap-4">
              <p className="text-muted-foreground text-sm">
                {t("importShipments.landedCostNote")}
              </p>

              <FieldGroup className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <Label htmlFor="import-shipments-importShipments-freight">
                    {t("importShipments.freight")}
                  </Label>
                  <NumberInput
                    id="import-shipments-importShipments-freight"
                    onValueChange={setFreightCost}
                    step="any"
                    value={freightCost}
                  />
                </Field>
                <Field>
                  <Label htmlFor="import-shipments-importShipments-insurance">
                    {t("importShipments.insurance")}
                  </Label>
                  <NumberInput
                    id="import-shipments-importShipments-insurance"
                    onValueChange={setInsuranceCost}
                    step="any"
                    value={insuranceCost}
                  />
                </Field>
                <Field>
                  <Label htmlFor="import-shipments-importShipments-duty">
                    {t("importShipments.duty")}
                  </Label>
                  <NumberInput
                    id="import-shipments-importShipments-duty"
                    onValueChange={setCustomsDuty}
                    step="any"
                    value={customsDuty}
                  />
                </Field>
                <Field>
                  <Label htmlFor="import-shipments-importShipments-clearance">
                    {t("importShipments.clearance")}
                  </Label>
                  <NumberInput
                    id="import-shipments-importShipments-clearance"
                    onValueChange={setClearanceFees}
                    step="any"
                    value={clearanceFees}
                  />
                </Field>
                <Field>
                  <Label htmlFor="import-shipments-importShipments-other">
                    {t("importShipments.other")}
                  </Label>
                  <NumberInput
                    id="import-shipments-importShipments-other"
                    onValueChange={setOtherCosts}
                    step="any"
                    value={otherCosts}
                  />
                </Field>
                <Field>
                  {/* biome-ignore lint/a11y/noLabelWithoutControl: labels a group of controls or a Radix group heading, not a single control */}
                  <Label>{t("importShipments.overhead")}</Label>
                  <p className="font-medium">
                    {formatMoney(overheadPreview, shipmentCurrency)}
                  </p>
                </Field>
              </FieldGroup>

              <Button
                disabled={busy || detail.status === "received"}
                onClick={saveCosts}
                type="button"
                variant="outline"
              >
                {busy ? t("common.loading") : t("importShipments.saveCosts")}
              </Button>

              {detail.status === "received" ? (
                <p className="text-muted-foreground text-sm">
                  {t("importShipments.status.received")}
                </p>
              ) : (
                <div className="space-y-3 border-t pt-4">
                  <h3 className="font-medium">
                    {t("importShipments.receiveStock")}
                  </h3>
                  <BillCurrencyFields
                    locked={lines.length > 0}
                    needsRate={receiveNeedsRate}
                    onCurrencyChange={setBillCurrency}
                    onRateChange={setBillRate}
                    rate={billRate}
                    value={billCurrency}
                  />
                  <div className="flex flex-wrap items-end gap-2">
                    <ProductCombobox
                      onValueChange={setPickProduct}
                      products={products}
                      value={pickProduct}
                    />
                    <NumberInput
                      aria-label={t("purchases.qty")}
                      className="w-24"
                      min={1}
                      onValueChange={setLineQty}
                      value={lineQty}
                    />
                    <NumberInput
                      aria-label={t("purchases.unitCostIn", {
                        currency: currencyLabel(billCurrency),
                      })}
                      className="w-32"
                      onValueChange={setLineCost}
                      step="any"
                      value={lineCost}
                    />
                    <Button
                      data-icon="inline-start"
                      disabled={!(pickProduct && lineQty > 0)}
                      onClick={addLine}
                      type="button"
                      variant="outline"
                    >
                      <Plus aria-hidden />
                      {t("common.add")}
                    </Button>
                  </div>

                  {lines.length > 0 ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("nav.products")}</TableHead>
                          <TableHead>{t("purchases.qty")}</TableHead>
                          <TableHead>
                            {t("purchases.unitCostIn", {
                              currency: currencyLabel(billCurrency),
                            })}
                          </TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lines.map((line) => {
                          const product = products.find(
                            (p) => p.id === line.productId
                          );
                          return (
                            <TableRow key={line.key}>
                              <TableCell>
                                {product?.name ?? line.productId}
                              </TableCell>
                              <TableCell>{line.qty}</TableCell>
                              <TableCell>
                                {formatMoney(line.unitCost, billCurrency)}
                              </TableCell>
                              <TableCell>
                                <Button
                                  aria-label={t("common.delete")}
                                  onClick={() =>
                                    setLines((prev) =>
                                      prev.filter((l) => l.key !== line.key)
                                    )
                                  }
                                  size="icon-sm"
                                  type="button"
                                  variant="ghost"
                                >
                                  <Trash2 aria-hidden />
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  ) : null}

                  <Button
                    disabled={busy || lines.length === 0 || !isMudirDesktop()}
                    onClick={receiveStock}
                    type="button"
                  >
                    {busy
                      ? t("common.loading")
                      : t("importShipments.receiveStock")}
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </main>
  );
}

function PageHeaderActions({
  onNew,
  t,
}: {
  onNew: () => void;
  t: (key: TranslationKey) => string;
}) {
  return (
    <div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-10 -mx-6 border-b px-6 py-4 backdrop-blur">
      <div className="flex items-center justify-between gap-4">
        <PageTitle href="/purchases">{t("importShipments.title")}</PageTitle>
        <div className="flex gap-2">
          <Button onClick={onNew} type="button">
            {t("importShipments.new")}
          </Button>
          <Button asChild type="button" variant="outline">
            <Link href="/purchases">{t("nav.purchases")}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
