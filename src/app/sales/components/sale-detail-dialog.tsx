"use client";

import { Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { SaleDetailView } from "@/app/sales/components/sale-detail-view";
import type { EditableSaleLine } from "@/app/sales/components/sale-edit-form";
import { SaleEditForm } from "@/app/sales/components/sale-edit-form";
import type { CustomerRow } from "@/bridge/customers";
import { listCustomers } from "@/bridge/customers";
import type { ProductRow } from "@/bridge/products";
import { listProducts } from "@/bridge/products";
import { listSalePayments, recordSalePayment } from "@/bridge/sale-payments";
import type { SaleDetail } from "@/bridge/sales";
import { getSaleDetail, returnPosSale, updatePosSale } from "@/bridge/sales";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { parseCurrency } from "@/domain/money/currency";
import { useI18n } from "@/i18n/hooks";
import { toastSuccess, toastTranslatedError } from "@/lib/app-toast";
import { isMudirDesktop } from "@/lib/runtime";
import { getSaleAmounts } from "@/lib/sale-display";
import { translateError } from "@/lib/translate-error";

interface SaleDetailDialogProps {
  onChanged: () => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  saleId: string | null;
}

function linesFromDetail(detail: SaleDetail): EditableSaleLine[] {
  return detail.items.map((item) => ({
    id: item.id,
    key: item.id,
    productId: item.product_id,
    productName: item.product_name ?? item.product_id,
    quantity: item.quantity,
    unitPrice: item.unit_price,
  }));
}

export function SaleDetailDialog({
  onChanged,
  onOpenChange,
  open,
  saleId,
}: SaleDetailDialogProps) {
  const { t } = useI18n();
  const uid = useId();
  const payAmountId = `${uid}-pay-amount`;
  const payDateId = `${uid}-pay-date`;

  const [detail, setDetail] = useState<SaleDetail | null>(null);
  const [payments, setPayments] = useState<
    Awaited<ReturnType<typeof listSalePayments>>
  >([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [editing, setEditing] = useState(false);
  const [editCustomerId, setEditCustomerId] = useState("");
  const [editDiscount, setEditDiscount] = useState(0);
  const [editLines, setEditLines] = useState<EditableSaleLine[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [returnConfirmOpen, setReturnConfirmOpen] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);
  const [returnSubmitting, setReturnSubmitting] = useState(false);

  const loadDetail = useCallback(async (id: string) => {
    const [saleDetail, salePayments, customerRows, productRows] =
      await Promise.all([
        getSaleDetail(id),
        listSalePayments(id),
        listCustomers(),
        listProducts(),
      ]);
    setDetail(saleDetail);
    setPayments(salePayments);
    setCustomers(customerRows);
    setProducts(productRows);
    if (saleDetail) {
      const { balanceDue } = getSaleAmounts(saleDetail.sale);
      setPaymentAmount(balanceDue);
      setEditCustomerId(saleDetail.sale.customer_id ?? "");
      setEditDiscount(saleDetail.sale.discount_amount);
      setEditLines(linesFromDetail(saleDetail));
    }
  }, []);

  useEffect(() => {
    if (open && saleId) {
      loadDetail(saleId).catch(() => undefined);
    } else {
      setDetail(null);
      setPayments([]);
      setEditing(false);
      setEditError(null);
      setPaymentError(null);
      setReturnError(null);
      setReturnConfirmOpen(false);
    }
  }, [loadDetail, open, saleId]);

  const saleAmounts = useMemo(
    () => (detail ? getSaleAmounts(detail.sale) : null),
    [detail]
  );

  const confirmReturn = async () => {
    if (!saleId) {
      return;
    }
    setReturnError(null);
    setReturnSubmitting(true);
    try {
      await returnPosSale({ originalSaleId: saleId });
      setReturnConfirmOpen(false);
      onOpenChange(false);
      await onChanged();
      toastSuccess(t("pos.toast.returnComplete"));
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      toastTranslatedError(t, error);
      setReturnError(translateError(t, message));
    } finally {
      setReturnSubmitting(false);
    }
  };

  const submitPayment = async () => {
    if (!(saleId && detail && saleAmounts)) {
      return;
    }
    setPaymentError(null);
    setPaymentBusy(true);
    try {
      await recordSalePayment({
        amount: paymentAmount,
        paymentDate: `${paymentDate}T12:00:00.000Z`,
        saleId,
      });
      toastSuccess(t("pos.toast.paymentRecorded"));
      await loadDetail(saleId);
      await onChanged();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      toastTranslatedError(t, error);
      setPaymentError(translateError(t, message));
    } finally {
      setPaymentBusy(false);
    }
  };

  const startEditing = () => {
    if (!detail) {
      return;
    }
    setEditCustomerId(detail.sale.customer_id ?? "");
    setEditDiscount(detail.sale.discount_amount);
    setEditLines(linesFromDetail(detail));
    setEditError(null);
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!saleId) {
      return;
    }
    setEditError(null);
    setEditBusy(true);
    try {
      await updatePosSale({
        customerId: editCustomerId || null,
        discountAmount: editDiscount,
        items: editLines.map((line) => ({
          id: line.id,
          productId: line.productId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
        })),
        saleId,
        taxAmount: detail?.sale.tax_amount ?? 0,
      });
      toastSuccess(t("sales.toast.updated"));
      setEditing(false);
      await loadDetail(saleId);
      await onChanged();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      toastTranslatedError(t, error);
      setEditError(translateError(t, message));
    } finally {
      setEditBusy(false);
    }
  };

  const isReturned = Boolean(detail?.sale.returned_at);
  const balanceDue = saleAmounts?.balanceDue ?? 0;
  const canEdit = Boolean(detail && !isReturned && isMudirDesktop());

  let body: ReactNode = (
    <p className="text-muted-foreground text-sm">{t("common.loading")}</p>
  );
  if (detail && saleAmounts) {
    if (editing) {
      body = (
        <div className="space-y-3">
          {editError ? (
            <Alert variant="destructive">
              <AlertDescription>{editError}</AlertDescription>
            </Alert>
          ) : null}
          <SaleEditForm
            customerId={editCustomerId}
            customers={customers}
            discount={editDiscount}
            lines={editLines}
            onCancel={() => {
              setEditing(false);
              setEditError(null);
            }}
            onCustomerChange={setEditCustomerId}
            onDiscountChange={setEditDiscount}
            onLinesChange={setEditLines}
            onSave={() => {
              saveEdit().catch(() => undefined);
            }}
            products={products}
            saleCurrency={parseCurrency(detail.sale.currency_code)}
            saving={editBusy}
            usdRate={detail.sale.usd_rate ?? null}
          />
        </div>
      );
    } else {
      body = (
        <SaleDetailView
          balanceDue={balanceDue}
          detail={detail}
          onSubmitPayment={() => {
            submitPayment().catch(() => undefined);
          }}
          payAmountId={payAmountId}
          payDateId={payDateId}
          paymentAmount={paymentAmount}
          paymentBusy={paymentBusy}
          paymentDate={paymentDate}
          paymentError={paymentError}
          payments={payments}
          setPaymentAmount={setPaymentAmount}
          setPaymentDate={setPaymentDate}
          t={t}
        />
      );
    }
  }

  return (
    <>
      <Dialog onOpenChange={onOpenChange} open={open}>
        <DialogContent className="flex max-h-[min(90dvh,900px)] w-[min(calc(100vw-1.5rem),42rem)] flex-col overflow-hidden p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{t("pos.detail")}</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
          {editing ? null : (
            <DialogFooter className="flex-wrap gap-2">
              {canEdit ? (
                <Button
                  data-icon="inline-start"
                  onClick={startEditing}
                  type="button"
                  variant="outline"
                >
                  <Pencil aria-hidden />
                  {t("sales.edit")}
                </Button>
              ) : null}
              {detail && !isReturned ? (
                <Button
                  disabled={!isMudirDesktop()}
                  onClick={() => setReturnConfirmOpen(true)}
                  type="button"
                  variant="destructive"
                >
                  {t("pos.return")}
                </Button>
              ) : null}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={setReturnConfirmOpen} open={returnConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("pos.return")}</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">
            {t("pos.returnConfirm")}
          </p>
          {returnError ? (
            <Alert variant="destructive">
              <AlertDescription>{returnError}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <Button
              disabled={returnSubmitting}
              onClick={() => setReturnConfirmOpen(false)}
              type="button"
              variant="outline"
            >
              {t("common.cancel")}
            </Button>
            <Button
              disabled={returnSubmitting || !isMudirDesktop()}
              onClick={() => {
                confirmReturn().catch(() => undefined);
              }}
              type="button"
              variant="destructive"
            >
              {returnSubmitting
                ? t("common.loading")
                : t("pos.returnConfirmAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
