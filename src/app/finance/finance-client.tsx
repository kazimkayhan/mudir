"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import type { ExpenseRow } from "@/bridge/expenses";
import {
  deleteExpense,
  insertExpense,
  listExpenses,
  updateExpense,
} from "@/bridge/expenses";
import { PageTitle } from "@/components/app-icons";
import {
  CurrencyToggle,
  formatUsdRate,
  UsdRateField,
} from "@/components/currency-fields";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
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
import type { CurrencyCode } from "@/domain/money/currency";
import { parseCurrency } from "@/domain/money/currency";
import { useI18n } from "@/i18n/hooks";
import { toastSuccess, toastTranslatedError } from "@/lib/app-toast";
import {
  expenseCategoryLabel as categoryLabel,
  EXPENSE_CATEGORY_PRESETS as PRESETS,
} from "@/lib/expense-category";
import { formatDate, formatMoney } from "@/lib/format";
import { confirmAction } from "@/lib/native-dialog";
import { translateError } from "@/lib/translate-error";

interface ExpenseDraft {
  amount: number;
  category: string;
  currency: CurrencyCode;
  id: string;
  note: string | null;
  usdRate: number | null;
}

const toDraft = (row: ExpenseRow): ExpenseDraft => {
  const currency = parseCurrency(row.currency_code);
  return {
    amount: row.amount,
    category: row.category,
    currency,
    id: row.id,
    note: row.note,
    usdRate: currency === "USD" ? row.exchange_rate : null,
  };
};

export function FinanceClient() {
  const { t } = useI18n();
  const catId = useId();
  const amtId = useId();
  const noteId = useId();
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [category, setCategory] = useState("other");
  const [amount, setAmount] = useState(0);
  const [expNote, setExpNote] = useState("");
  const [expCurrency, setExpCurrency] = useState<CurrencyCode>("AFN");
  const [expRate, setExpRate] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editRow, setEditRow] = useState<ExpenseDraft | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      setExpenses(await listExpenses(100));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(translateError(t, message));
    }
  }, [t]);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  const addExpense = async () => {
    if (amount <= 0) {
      setError(t("validation.amountPositive"));
      return;
    }
    if (!category.trim()) {
      setError(t("validation.nameRequired"));
      return;
    }
    if (expCurrency === "USD" && expRate === null) {
      setError(t("validation.exchangeRateRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await insertExpense({
        amount,
        category: category.trim(),
        currency: expCurrency,
        note: expNote.trim() || undefined,
        usdRate: expCurrency === "USD" ? expRate : null,
      });
      setExpNote("");
      toastSuccess(t("common.toast.created"));
      await refresh();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toastTranslatedError(t, e);
      setError(translateError(t, message));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editRow) {
      return;
    }
    setError(null);
    try {
      await updateExpense({
        amount: editRow.amount,
        category: editRow.category,
        currency: editRow.currency,
        id: editRow.id,
        note: editRow.note ?? undefined,
        usdRate: editRow.currency === "USD" ? editRow.usdRate : null,
      });
      setEditRow(null);
      toastSuccess(t("common.toast.updated"));
      await refresh();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toastTranslatedError(t, e);
      setError(translateError(t, message));
    }
  };

  const columns = useMemo<ColumnDef<ExpenseRow>[]>(
    () => [
      {
        accessorKey: "category",
        cell: ({ row }) => (
          <>
            {categoryLabel(t, row.original.category)}
            <div className="text-muted-foreground text-xs">
              {formatDate(row.original.created_at)}
            </div>
          </>
        ),
        header: t("finance.title"),
      },
      {
        accessorKey: "amount",
        cell: ({ row }) => {
          const currency = parseCurrency(row.original.currency_code);
          return (
            <>
              {formatMoney(row.original.amount, currency)}
              {currency === "USD" ? (
                <div className="text-muted-foreground text-xs">
                  {t("currency.rateUsed", {
                    rate: formatUsdRate(row.original.exchange_rate),
                  })}
                </div>
              ) : null}
            </>
          );
        },
        header: t("common.amount"),
      },
      {
        cell: ({ row }) => (
          <div className="flex gap-2">
            <Button
              onClick={() => setEditRow(toDraft(row.original))}
              size="sm"
              type="button"
              variant="outline"
            >
              {t("common.edit")}
            </Button>
            <Button
              onClick={() => {
                confirmAction(t("common.deleteConfirm"), t("common.delete"))
                  .then(async (confirmed) => {
                    if (!confirmed) {
                      return;
                    }
                    await deleteExpense(row.original.id);
                    toastSuccess(t("common.toast.deleted"));
                    await refresh();
                  })
                  .catch((e: unknown) => toastTranslatedError(t, e));
              }}
              size="sm"
              type="button"
              variant="destructive"
            >
              {t("common.delete")}
            </Button>
          </div>
        ),
        enableSorting: false,
        header: t("common.actions"),
        id: "actions",
      },
    ],
    [refresh, t]
  );

  return (
    <main className="mx-auto max-w-3xl px-6 pb-6">
      <PageHeader>
        <PageTitle href="/finance">{t("finance.title")}</PageTitle>
        <p className="text-muted-foreground mt-1 text-sm">
          {t("finance.addExpense")}
        </p>
      </PageHeader>

      {error ? (
        <Alert className="mt-4" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>{t("finance.addExpense")}</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <Label htmlFor={catId}>{t("finance.title")}</Label>
              <Select onValueChange={setCategory} value={category}>
                <SelectTrigger id={catId}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRESETS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {categoryLabel(t, p)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <span className="text-sm font-medium">
                {t("finance.expenseCurrency")}
              </span>
              <CurrencyToggle
                label={t("finance.expenseCurrency")}
                onValueChange={setExpCurrency}
                value={expCurrency}
              />
            </Field>
            {expCurrency === "USD" ? (
              <UsdRateField onValueChange={setExpRate} value={expRate} />
            ) : null}
            <Field>
              <Label htmlFor={amtId}>
                {t("common.amountIn", {
                  currency: t(`currency.${expCurrency}`),
                })}
              </Label>
              <NumberInput
                id={amtId}
                onValueChange={setAmount}
                value={amount}
              />
            </Field>
            <Field>
              <Label htmlFor={noteId}>{t("common.note")}</Label>
              <Input
                id={noteId}
                onChange={(e) => setExpNote(e.target.value)}
                value={expNote}
              />
            </Field>
            <Button
              data-icon="inline-start"
              disabled={busy || amount <= 0}
              onClick={() => {
                addExpense().catch(() => undefined);
              }}
              type="button"
            >
              <Plus aria-hidden />
              {busy ? t("common.loading") : t("common.add")}
            </Button>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>{t("finance.title")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={expenses}
            getSearchText={(expense) =>
              [categoryLabel(t, expense.category), expense.note ?? ""].join(" ")
            }
          />
        </CardContent>
      </Card>

      <Dialog onOpenChange={() => setEditRow(null)} open={editRow !== null}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("finance.editExpense")}</DialogTitle>
          </DialogHeader>
          {editRow ? (
            <FieldGroup>
              <Field>
                <Label htmlFor="finance-finance-title">
                  {t("finance.title")}
                </Label>
                <Input
                  id="finance-finance-title"
                  onChange={(ev) =>
                    setEditRow({ ...editRow, category: ev.target.value })
                  }
                  value={editRow.category}
                />
              </Field>
              <Field>
                <span className="text-sm font-medium">
                  {t("finance.expenseCurrency")}
                </span>
                <CurrencyToggle
                  label={t("finance.expenseCurrency")}
                  onValueChange={(currency) =>
                    setEditRow({ ...editRow, currency })
                  }
                  value={editRow.currency}
                />
              </Field>
              {editRow.currency === "USD" ? (
                <UsdRateField
                  onValueChange={(usdRate) =>
                    setEditRow({ ...editRow, usdRate })
                  }
                  value={editRow.usdRate}
                />
              ) : null}
              <Field>
                <Label htmlFor="finance-expense-amount">
                  {t("common.amountIn", {
                    currency: t(`currency.${editRow.currency}`),
                  })}
                </Label>
                <NumberInput
                  id="finance-expense-amount"
                  onValueChange={(nextAmount) =>
                    setEditRow({ ...editRow, amount: nextAmount })
                  }
                  value={editRow.amount}
                />
              </Field>
            </FieldGroup>
          ) : null}
          <DialogFooter>
            <Button
              onClick={() => {
                saveEdit().catch(() => undefined);
              }}
              type="button"
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
