"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import type { CustomerRow } from "@/bridge/customers";
import {
  insertCustomer,
  listCustomers,
  listOrdersForCustomer,
  listSalesForCustomer,
  updateCustomer,
} from "@/bridge/customers";
import { exportCustomersCsv } from "@/bridge/data-export";
import {
  fetchCustomerStatement,
  listOpenSalesForCustomer,
  recordSalePayment,
} from "@/bridge/sale-payments";
import { PageTitle } from "@/components/app-icons";
import { CurrencyToggle, UsdRateField } from "@/components/currency-fields";
import { DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { AFGHAN_PROVINCES } from "@/domain/afghan-provinces";
import { parseCurrency } from "@/domain/money/currency";
import type { OpenDebt } from "@/hooks/use-debt-payment";
import { useDebtPayment } from "@/hooks/use-debt-payment";
import type { TranslationKey } from "@/i18n";
import { useI18n } from "@/i18n/hooks";
import { toastSuccess, toastTranslatedError } from "@/lib/app-toast";
import { currencyLabel, formatDate, formatMoney } from "@/lib/format";
import { isMudirDesktop } from "@/lib/runtime";
import { getSaleAmounts } from "@/lib/sale-display";
import { translateError } from "@/lib/translate-error";

function saleChannelLabel(
  channel: string,
  t: (key: TranslationKey) => string
): string {
  if (channel === "in_store") {
    return t("reports.inStore");
  }
  if (channel === "online") {
    return t("reports.online");
  }
  return channel;
}

function orderStatusLabel(
  status: string,
  t: (key: TranslationKey) => string
): string {
  const key = `orders.status.${status}` as TranslationKey;
  const translated = t(key);
  return translated === key ? status : translated;
}

/** A credit sale's unpaid balance, in the sale's currency. */
const saleDebt = (
  sale: { balance_due: number; currency_code: string | null } | undefined
): OpenDebt | undefined =>
  sale
    ? { balance: sale.balance_due, currency: parseCurrency(sale.currency_code) }
    : undefined;

/** What the customer table search matches: name, phone and province. */
const customerSearchText = (customer: CustomerRow): string =>
  [customer.name, customer.phone ?? "", customer.province ?? ""].join(" ");

const customerDialogTitle = (customer: CustomerRow | null) =>
  customer ? "customers.editCustomer" : "customers.newCustomer";

/** The edit form's starting values; all empty for a new customer. */
const customerFormValues = (customer: CustomerRow | null) => ({
  address: customer?.address ?? "",
  businessName: customer?.business_name ?? "",
  name: customer?.name ?? "",
  phone: customer?.phone ?? "",
  province: customer?.province ?? "",
});

export function CustomersClient() {
  const { t } = useI18n();
  const uid = useId();
  const nameId = `${uid}-name`;
  const phoneId = `${uid}-phone`;
  const payAmountId = `${uid}-pay-amount`;
  const payDateId = `${uid}-pay-date`;
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editCustomer, setEditCustomer] = useState<CustomerRow | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [province, setProvince] = useState("");
  const [address, setAddress] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [sales, setSales] = useState<
    Awaited<ReturnType<typeof listSalesForCustomer>>
  >([]);
  const [openSales, setOpenSales] = useState<
    Awaited<ReturnType<typeof listOpenSalesForCustomer>>
  >([]);
  const [orders, setOrders] = useState<
    Awaited<ReturnType<typeof listOrdersForCustomer>>
  >([]);
  const [selectedSaleId, setSelectedSaleId] = useState("");
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [statementPayments, setStatementPayments] = useState<
    Awaited<ReturnType<typeof fetchCustomerStatement>>["payments"]
  >([]);

  const selectedOpenSale = openSales.find((s) => s.id === selectedSaleId);
  const payment = useDebtPayment(saleDebt(selectedOpenSale));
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
      setCustomers(await listCustomers());
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  /** Opens the dialog empty (new customer) or filled from `customer` (edit). */
  const openDialog = (customer: CustomerRow | null) => {
    const form = customerFormValues(customer);
    setEditCustomer(customer);
    setName(form.name);
    setPhone(form.phone);
    setBusinessName(form.businessName);
    setProvince(form.province);
    setAddress(form.address);
    setSaveError(null);
    setDialogOpen(true);
  };
  const openCreate = () => openDialog(null);
  const openEdit = (c: CustomerRow) => openDialog(c);

  const save = async () => {
    if (!name.trim()) {
      setSaveError(t("validation.nameRequired"));
      return;
    }
    setSaveError(null);
    setSaveBusy(true);
    try {
      const payload = {
        address,
        businessName,
        name: name.trim(),
        phone,
        province,
      };
      if (editCustomer) {
        await updateCustomer({ ...payload, id: editCustomer.id });
      } else {
        await insertCustomer(payload);
      }
      setDialogOpen(false);
      toastSuccess(
        t(editCustomer ? "common.toast.updated" : "common.toast.created")
      );
      await refresh();
    } catch (e: unknown) {
      toastTranslatedError(t, e);
      setSaveError(
        translateError(t, e instanceof Error ? e.message : String(e))
      );
    } finally {
      setSaveBusy(false);
    }
  };

  const showDetail = async (id: string) => {
    setDetailId(id);
    const [s, o, open, statement] = await Promise.all([
      listSalesForCustomer(id),
      listOrdersForCustomer(id),
      listOpenSalesForCustomer(id),
      fetchCustomerStatement(id),
    ]);
    setSales(s);
    setOrders(o);
    setOpenSales(open);
    setStatementPayments(statement.payments);
    const [firstOpen] = open;
    setSelectedSaleId(firstOpen?.id ?? "");
    payment.startPaying(saleDebt(firstOpen));
    setPaymentDate(new Date().toISOString().slice(0, 10));
  };

  const onSelectOpenSale = (saleId: string) => {
    setSelectedSaleId(saleId);
    payment.startPaying(saleDebt(openSales.find((s) => s.id === saleId)));
  };

  const submitSalePayment = async () => {
    if (!(detailId && selectedSaleId)) {
      return;
    }
    const sale = openSales.find((s) => s.id === selectedSaleId);
    if (!sale) {
      return;
    }
    setError(null);
    setPaymentBusy(true);
    try {
      await recordSalePayment({
        amount: paymentAmount,
        currency: paymentCurrency,
        paymentDate: `${paymentDate}T12:00:00.000Z`,
        saleId: selectedSaleId,
        usdRate: payment.submitRate,
      });
      toastSuccess(t("pos.toast.paymentRecorded"));
      await showDetail(detailId);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toastTranslatedError(t, e);
      setError(translateError(t, message));
    } finally {
      setPaymentBusy(false);
    }
  };

  const columns: ColumnDef<CustomerRow>[] = [
    {
      accessorKey: "name",
      header: t("validation.nameRequired"),
    },
    {
      accessorKey: "phone",
      cell: ({ getValue }) => {
        const value = getValue() as string | null;
        return value && value.length > 0 ? value : "—";
      },
      header: t("orders.source.phone"),
    },
    {
      cell: ({ row }) => (
        <div className="flex gap-2">
          <Button
            onClick={() => {
              showDetail(row.original.id).catch(() => undefined);
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("common.view")}
          </Button>
          <Button
            onClick={() => {
              openEdit(row.original);
            }}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("common.edit")}
          </Button>
        </div>
      ),
      enableSorting: false,
      header: t("common.actions"),
      id: "actions",
    },
  ];

  return (
    <main className="mx-auto max-w-4xl px-6 pb-6">
      <PageHeader>
        <div className="flex items-center justify-between gap-4">
          <PageTitle href="/customers">{t("customers.title")}</PageTitle>
          <div className="flex gap-2">
            <Button data-icon="inline-start" onClick={openCreate} type="button">
              <Plus aria-hidden />
              {t("common.add")}
            </Button>
            <Button
              onClick={() => {
                exportCustomersCsv()
                  .then(() => toastSuccess(t("common.toast.exported")))
                  .catch((e: unknown) => toastTranslatedError(t, e));
              }}
              type="button"
              variant="outline"
            >
              {t("data.export.customers")}
            </Button>
          </div>
        </div>
      </PageHeader>

      {error ? (
        <Alert className="mt-4" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!error && customers.length === 0 ? (
        <EmptyState
          action={{ label: t("common.add"), onClick: openCreate }}
          description={t("onboarding.customers.emptyHint")}
          title={t("common.empty")}
        />
      ) : (
        <Card className="mt-4">
          <CardContent className="p-0 pt-0">
            <DataTable
              columns={columns}
              data={customers}
              getSearchText={customerSearchText}
            />
          </CardContent>
        </Card>
      )}

      <Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(customerDialogTitle(editCustomer))}</DialogTitle>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <Label htmlFor={nameId}>{t("common.name")}</Label>
              <Input
                dir="auto"
                id={nameId}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                value={name}
              />
            </Field>
            <Field>
              <Label htmlFor={phoneId}>{t("orders.source.phone")}</Label>
              <Input
                dir="auto"
                id={phoneId}
                inputMode="tel"
                onChange={(e) => {
                  setPhone(e.target.value);
                }}
                type="tel"
                value={phone}
              />
            </Field>
            <Field>
              <Label htmlFor={`${uid}-business-name`}>
                {t("customers.businessName")}
              </Label>
              <Input
                id={`${uid}-business-name`}
                onChange={(e) => setBusinessName(e.target.value)}
                value={businessName}
              />
            </Field>
            <Field>
              <Label htmlFor={`${uid}-province`}>
                {t("customers.province")}
              </Label>
              <Input
                autoComplete="off"
                dir="auto"
                id={`${uid}-province`}
                list={`${uid}-provinces`}
                onChange={(e) => setProvince(e.target.value)}
                placeholder={t("customers.provincePlaceholder")}
                value={province}
              />
              <datalist id={`${uid}-provinces`}>
                {AFGHAN_PROVINCES.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </Field>
            <Field>
              <Label htmlFor={`${uid}-address`}>{t("customers.address")}</Label>
              <Textarea
                dir="auto"
                id={`${uid}-address`}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
                value={address}
              />
            </Field>
            {saveError ? (
              <p className="text-destructive text-sm" role="alert">
                {saveError}
              </p>
            ) : null}
          </FieldGroup>
          <DialogFooter>
            <Button
              onClick={() => setDialogOpen(false)}
              type="button"
              variant="outline"
            >
              {t("common.cancel")}
            </Button>
            <Button
              disabled={saveBusy}
              onClick={() => {
                save().catch(() => undefined);
              }}
              type="button"
            >
              {saveBusy ? t("common.saving") : t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={() => setDetailId(null)} open={detailId !== null}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("customers.history")}</DialogTitle>
          </DialogHeader>
          <Tabs defaultValue={openSales.length > 0 ? "balances" : "sales"}>
            <TabsList>
              <TabsTrigger type="button" value="balances">
                {t("payments.openBalances")}
              </TabsTrigger>
              <TabsTrigger type="button" value="sales">
                {t("sales.tabs.checkout")}
              </TabsTrigger>
              <TabsTrigger type="button" value="orders">
                {t("sales.tabs.orders")}
              </TabsTrigger>
              <TabsTrigger type="button" value="statement">
                {t("customers.statement")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="balances">
              <Card>
                <CardContent className="space-y-4 pt-4 text-sm">
                  {openSales.length === 0 ? (
                    <p className="text-muted-foreground">—</p>
                  ) : (
                    <>
                      <ul className="divide-border divide-y rounded-md border">
                        {openSales.map((s) => (
                          <li className="px-3 py-2" key={s.id}>
                            <button
                              className={`flex w-full justify-between gap-2 text-start ${
                                selectedSaleId === s.id
                                  ? "text-primary font-medium"
                                  : ""
                              }`}
                              onClick={() => onSelectOpenSale(s.id)}
                              type="button"
                            >
                              <span>{formatDate(s.created_at)}</span>
                              <span>
                                {formatMoney(s.balance_due, s.currency_code)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                      {selectedSaleId ? (
                        <FieldGroup>
                          <Field>
                            {/* biome-ignore lint/a11y/noLabelWithoutControl: labels the currency button group below */}
                            <Label>{t("payments.payCurrency")}</Label>
                            <CurrencyToggle
                              label={t("payments.payCurrency")}
                              onValueChange={onPaymentCurrencyChange}
                              value={paymentCurrency}
                            />
                          </Field>
                          {paymentNeedsRate ? (
                            <UsdRateField
                              onValueChange={setPaymentRate}
                              value={paymentRate}
                            />
                          ) : null}
                          <Field>
                            <Label htmlFor={payAmountId}>
                              {t("payments.paymentAmountIn", {
                                currency: currencyLabel(paymentCurrency),
                              })}
                            </Label>
                            <NumberInput
                              id={payAmountId}
                              max={payableBalance}
                              min={0}
                              onValueChange={(value) =>
                                setPaymentAmount(value ?? 0)
                              }
                              value={paymentAmount}
                            />
                          </Field>
                          <Field>
                            <Label htmlFor={payDateId}>
                              {t("payments.paymentDate")}
                            </Label>
                            <Input
                              id={payDateId}
                              onChange={(e) => setPaymentDate(e.target.value)}
                              type="date"
                              value={paymentDate}
                            />
                          </Field>
                          <Button
                            disabled={
                              paymentBusy ||
                              paymentAmount <= 0 ||
                              payableBalance === undefined ||
                              paymentAmount > payableBalance ||
                              !isMudirDesktop()
                            }
                            onClick={() => {
                              submitSalePayment().catch(() => undefined);
                            }}
                            type="button"
                          >
                            {paymentBusy
                              ? t("common.loading")
                              : t("customers.recordPayment")}
                          </Button>
                        </FieldGroup>
                      ) : null}
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="sales">
              <Card>
                <CardContent className="space-y-2 pt-4 text-sm">
                  {sales.length === 0 ? (
                    <p className="text-muted-foreground">—</p>
                  ) : (
                    sales.map((s) => {
                      const { balanceDue } = getSaleAmounts(s);
                      return (
                        <div className="flex justify-between gap-2" key={s.id}>
                          <span>{formatDate(s.created_at)}</span>
                          <span>
                            {formatMoney(s.total_amount, s.currency_code)} (
                            {saleChannelLabel(s.channel, t)})
                            {balanceDue > 0
                              ? ` · ${t("payments.balanceDue")}: ${formatMoney(balanceDue, s.currency_code)}`
                              : ""}
                          </span>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="orders">
              <Card>
                <CardContent className="space-y-2 pt-4 text-sm">
                  {orders.length === 0 ? (
                    <p className="text-muted-foreground">—</p>
                  ) : (
                    orders.map((o) => (
                      <div className="flex justify-between gap-2" key={o.id}>
                        <span>{formatDate(o.created_at)}</span>
                        <span>{orderStatusLabel(o.status, t)}</span>
                        <span>
                          {formatMoney(o.total_amount, o.currency_code)}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="statement">
              <Card>
                <CardContent className="space-y-4 pt-4 text-sm">
                  <div>
                    <h4 className="mb-2 font-medium">
                      {t("payments.openBalances")}
                    </h4>
                    {openSales.length === 0 ? (
                      <p className="text-muted-foreground">—</p>
                    ) : (
                      openSales.map((s) => (
                        <div
                          className="flex justify-between gap-2 border-b py-1"
                          key={s.id}
                        >
                          <span>{formatDate(s.created_at)}</span>
                          <span>
                            {formatMoney(s.balance_due, s.currency_code)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                  <div>
                    <h4 className="mb-2 font-medium">
                      {t("customers.recentPayments")}
                    </h4>
                    {statementPayments.length === 0 ? (
                      <p className="text-muted-foreground">—</p>
                    ) : (
                      statementPayments.map((p) => (
                        <div
                          className="flex justify-between gap-2 border-b py-1"
                          key={`${p.sale_id}-${p.created_at}`}
                        >
                          <span>{formatDate(p.created_at)}</span>
                          <span>{formatMoney(p.amount, p.currency_code)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </main>
  );
}
