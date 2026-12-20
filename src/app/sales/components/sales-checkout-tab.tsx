"use client";

import { Printer } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { SaleCartTable } from "@/app/sales/components/sale-cart-table";
import { SalePaymentPanel } from "@/app/sales/components/sale-payment-panel";
import { ReceiptBody } from "@/app/sales/components/sale-receipt";
import { useSaleCartActions } from "@/app/sales/hooks/use-sale-cart";
import { useSaleKeyboardComplete } from "@/app/sales/hooks/use-sale-keyboard";
import { useSaleSubmit } from "@/app/sales/hooks/use-sale-submit";
import type { PaymentRow, Receipt } from "@/app/sales/types";
import type { CustomerRow } from "@/bridge/customers";
import { listCustomers } from "@/bridge/customers";
import type { ProductRow } from "@/bridge/products";
import { listProducts } from "@/bridge/products";
import { formatUsdRate } from "@/components/currency-fields";
import { BatchPickerDialog } from "@/components/inventory/batch-picker-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CurrencyCode } from "@/domain/money/currency";
import {
  capAllCheckoutPayments,
  checkoutAllowsOverpay,
  maxCheckoutPaymentForRow,
} from "@/domain/sales/checkout-payment";
import {
  computeSaleMoney,
  defaultSaleCurrency,
  saleNeedsUsdRate,
} from "@/domain/sales/sale-money";
import { useI18n } from "@/i18n/hooks";
import { translateError } from "@/lib/translate-error";

interface SalesCheckoutTabProps {
  onSaleComplete: () => Promise<void>;
}

const INITIAL_PAYMENT_ROWS: PaymentRow[] = [
  { amount: 0, currency: "AFN", key: "pay-1", method: "cash" },
];

/** The default single cash row: the whole total, in the sale currency. */
const followTotal = (
  rows: PaymentRow[],
  total: number,
  saleCurrency: CurrencyCode
): PaymentRow[] =>
  rows.map((row, index) =>
    index === 0 ? { ...row, amount: total, currency: saleCurrency } : row
  );

export function SalesCheckoutTab({ onSaleComplete }: SalesCheckoutTabProps) {
  const { t } = useI18n();
  const uid = useId();
  const ids = {
    customer: `${uid}-customer`,
    discount: `${uid}-disc`,
    price: `${uid}-price`,
    qty: `${uid}-qty`,
    scan: `${uid}-scan`,
  };

  const [products, setProducts] = useState<ProductRow[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [cart, setCart] = useState<import("@/app/sales/types").CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [lineQty, setLineQty] = useState(1);
  const [linePrice, setLinePrice] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receiptDialogOpen, setReceiptDialogOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<Receipt | null>(null);
  const [scanCode, setScanCode] = useState("");
  // Until the cashier edits the payment, the single cash row follows the
  // total, so an ordinary cash sale needs no typing at all.
  const [payment, setPayment] = useState<{
    rows: PaymentRow[];
    touched: boolean;
  }>({ rows: INITIAL_PAYMENT_ROWS, touched: false });
  // null: follow the cart (all-dollar cart → dollar sale). Set once the
  // cashier picks a currency.
  const [saleCurrencyChoice, setSaleCurrencyChoice] =
    useState<CurrencyCode | null>(null);
  const [usdRate, setUsdRate] = useState<number | null>(null);
  const [batchPickTarget, setBatchPickTarget] = useState<{
    price: number;
    product: ProductRow;
    qty: number;
  } | null>(null);

  const refreshCatalog = useCallback(async () => {
    setError(null);
    try {
      const [productRows, customerRows] = await Promise.all([
        listProducts(),
        listCustomers(),
      ]);
      setProducts(productRows);
      setCustomers(customerRows);
      setPayment({ rows: INITIAL_PAYMENT_ROWS, touched: false });
    } catch (loadError: unknown) {
      const message =
        loadError instanceof Error ? loadError.message : String(loadError);
      setError(translateError(t, message));
    }
  }, [t]);

  useEffect(() => {
    refreshCatalog().catch(() => undefined);
  }, [refreshCatalog]);

  const receiptLabels = useMemo(
    () => ({
      amountInWordsLabel: t("pos.receipt.amountInWords"),
      balanceDueLabel: t("pos.balanceDue"),
      changeLabel: t("pos.changeAmount"),
      discountLabel: t("common.discount"),
      paidLabel: t("pos.appliedAmount"),
      subtotalLabel: t("common.subtotal"),
      thanksLabel: t("pos.receipt.thanks"),
      totalLabel: t("common.total"),
    }),
    [t]
  );

  const {
    addProductToCart,
    addToCart,
    clearAddForm,
    maxAddQty,
    onAddQtyChange,
    onSearchChange,
    removeLine,
    selectedProductId,
    selectProduct,
    updateLineQty,
  } = useSaleCartActions({
    cart,
    linePrice,
    lineQty,
    products,
    scanCode,
    setBatchPickTarget,
    setCart,
    setError,
    setLinePrice,
    setLineQty,
    setScanCode,
    t,
  });

  const lineCurrencies = useMemo(
    () => cart.map((line) => line.currency),
    [cart]
  );
  const saleCurrency =
    saleCurrencyChoice ?? defaultSaleCurrency(lineCurrencies);
  const pricedLines = useMemo(
    () =>
      cart.map((line) => ({
        currency: line.currency,
        quantity: line.qty,
        unitPrice: line.unitPrice,
      })),
    [cart]
  );

  // Total before payments, so the untouched cash row can follow it.
  const baseMoney = useMemo(
    () =>
      computeSaleMoney({
        discount,
        lines: pricedLines,
        payments: [],
        saleCurrency,
        usdRate,
      }),
    [discount, pricedLines, saleCurrency, usdRate]
  );
  const total = baseMoney.rateMissing ? 0 : baseMoney.total;

  const paymentRows = useMemo(
    () =>
      payment.touched
        ? payment.rows
        : followTotal(payment.rows, total, saleCurrency),
    [payment, saleCurrency, total]
  );

  const money = useMemo(
    () =>
      computeSaleMoney({
        discount,
        lines: pricedLines,
        payments: paymentRows,
        saleCurrency,
        usdRate,
      }),
    [discount, paymentRows, pricedLines, saleCurrency, usdRate]
  );
  const needsRate = saleNeedsUsdRate({
    lines: pricedLines,
    payments: paymentRows,
    saleCurrency,
  });

  const allowOverpay = useMemo(
    () => checkoutAllowsOverpay(customerId, paymentRows),
    [customerId, paymentRows]
  );
  const capContext = useMemo(
    () => ({ allowOverpay, paymentRows, saleCurrency, total, usdRate }),
    [allowOverpay, paymentRows, saleCurrency, total, usdRate]
  );

  const setPaymentRows = useCallback(
    (update: React.SetStateAction<PaymentRow[]>) => {
      setPayment((prev) => {
        const base = prev.touched
          ? prev.rows
          : followTotal(prev.rows, total, saleCurrency);
        const rows = typeof update === "function" ? update(base) : update;
        return { rows, touched: true };
      });
    },
    [saleCurrency, total]
  );

  const handleCustomerChange = useCallback(
    (value: string) => {
      setCustomerId(value);
      setPayment((prev) => {
        // An untouched payment already equals the total; nothing to cap.
        if (!prev.touched) {
          return prev;
        }
        return {
          rows: capAllCheckoutPayments({
            ...capContext,
            allowOverpay: checkoutAllowsOverpay(value, prev.rows),
            paymentRows: prev.rows,
          }),
          touched: true,
        };
      });
    },
    [capContext]
  );

  const validation = useMemo(
    () => ({
      allowOverpay,
      cartLength: cart.length,
      customerId,
      money,
    }),
    [allowOverpay, cart.length, customerId, money]
  );

  const resetForNextSale = useCallback(() => {
    setCart([]);
    setCustomerId("");
    setDiscount(0);
    setSaleCurrencyChoice(null);
    setUsdRate(null);
    setPayment({ rows: INITIAL_PAYMENT_ROWS, touched: false });
  }, []);

  const submitSale = useSaleSubmit({
    cart,
    discount,
    onReset: resetForNextSale,
    onSuccess: async (receipt) => {
      setLastReceipt(receipt);
      setReceiptDialogOpen(true);
      await onSaleComplete();
    },
    paymentRows,
    saleCurrency,
    setError,
    setIsSubmitting,
    t,
    usdRate,
    validation,
  });

  useSaleKeyboardComplete({ isSubmitting, submitSale, validation });

  const fillRemaining = useCallback(() => {
    setPaymentRows((rows) => {
      const last = rows.at(-1);
      if (!last) {
        return [
          {
            amount: total,
            currency: saleCurrency,
            key: crypto.randomUUID(),
            method: "cash",
          },
        ];
      }
      const remaining =
        maxCheckoutPaymentForRow(last.key, {
          ...capContext,
          allowOverpay: false,
          paymentRows: rows,
        }) ?? last.amount;
      return rows.map((row) =>
        row.key === last.key ? { ...row, amount: remaining } : row
      );
    });
  }, [capContext, saleCurrency, setPaymentRows, total]);

  return (
    <div className="mt-6 space-y-4">
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {translateError(t, error)}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <SaleCartTable
          cart={cart}
          ids={ids}
          linePrice={linePrice}
          lineQty={lineQty}
          maxAddQty={maxAddQty}
          onAddQtyChange={onAddQtyChange}
          onAddToCart={addToCart}
          onRemoveLine={removeLine}
          onScanCodeChange={onSearchChange}
          onSelectProduct={selectProduct}
          onUpdateLineQty={updateLineQty}
          products={products}
          scanCode={scanCode}
          selectedProductId={selectedProductId}
          setLinePrice={setLinePrice}
        />

        <SalePaymentPanel
          capContext={capContext}
          cartLength={cart.length}
          customerId={customerId}
          customers={customers}
          discount={discount}
          ids={{ customer: ids.customer, discount: ids.discount }}
          isSubmitting={isSubmitting}
          money={money}
          needsRate={needsRate}
          onComplete={() => {
            submitSale().catch(() => undefined);
          }}
          onCustomerChange={handleCustomerChange}
          onDiscountChange={setDiscount}
          onFillRemaining={fillRemaining}
          onSaleCurrencyChange={setSaleCurrencyChoice}
          onUsdRateChange={setUsdRate}
          paymentRows={paymentRows}
          saleCurrency={saleCurrency}
          setPaymentRows={setPaymentRows}
          usdRate={usdRate}
          validation={validation}
        />
      </div>

      <Dialog onOpenChange={setReceiptDialogOpen} open={receiptDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("pos.lastReceipt")}</DialogTitle>
          </DialogHeader>
          {lastReceipt ? (
            <div className="print-receipt">
              <ReceiptBody
                rateLabel={
                  lastReceipt.usdRate
                    ? t("currency.rateUsed", {
                        rate: formatUsdRate(lastReceipt.usdRate),
                      })
                    : undefined
                }
                receipt={lastReceipt}
                tenderedLabel={t("pos.receipt.tendered")}
                title={t("app.name")}
                {...receiptLabels}
              />
            </div>
          ) : null}
          <DialogFooter className="print-hidden">
            <Button
              onClick={() => setReceiptDialogOpen(false)}
              type="button"
              variant="outline"
            >
              {t("pos.nextSale")}
            </Button>
            <Button
              data-icon="inline-start"
              onClick={() => window.print()}
              type="button"
            >
              <Printer aria-hidden />
              {t("pos.printReceipt")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BatchPickerDialog
        onClose={() => setBatchPickTarget(null)}
        onSelect={(batch) => {
          if (!batchPickTarget) {
            return;
          }
          const label =
            batch.serial_number ?? batch.lot_number ?? batch.id.slice(0, 8);
          const added = addProductToCart(
            batchPickTarget.product,
            batchPickTarget.qty,
            batchPickTarget.price,
            [{ batchId: batch.id, quantity: batchPickTarget.qty }],
            label
          );
          setBatchPickTarget(null);
          if (added) {
            clearAddForm();
          }
        }}
        open={batchPickTarget !== null}
        productId={batchPickTarget?.product.id ?? ""}
        productName={batchPickTarget?.product.name ?? ""}
        trackingMode={batchPickTarget?.product.tracking_mode ?? "serial"}
      />
    </div>
  );
}
