"use client";

import { Plus } from "lucide-react";
import { useMemo } from "react";
import type { CartLine } from "@/app/sales/types";
import type { ProductRow } from "@/bridge/products";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { lineAmount } from "@/domain/money/currency";
import { rankProductMatches } from "@/domain/products/search";
import { availableSaleQty } from "@/domain/sales/cart-stock";
import { useI18n } from "@/i18n/hooks";
import { currencyLabel, formatMoney } from "@/lib/format";

interface SaleCartTableProps {
  cart: CartLine[];
  ids: {
    price: string;
    qty: string;
    scan: string;
  };
  linePrice: number;
  lineQty: number;
  maxAddQty?: number;
  onAddQtyChange: (value: number) => void;
  onAddToCart: () => void;
  onRemoveLine: (key: string) => void;
  onScanCodeChange: (value: string) => void;
  onSelectProduct: (product: ProductRow) => void;
  onUpdateLineQty: (key: string, qty: number) => void;
  products: ProductRow[];
  scanCode: string;
  selectedProductId: string;
  setLinePrice: (value: number) => void;
}

export function SaleCartTable({
  cart,
  ids,
  linePrice,
  lineQty,
  maxAddQty,
  onAddQtyChange,
  onAddToCart,
  onRemoveLine,
  onScanCodeChange,
  onSelectProduct,
  onUpdateLineQty,
  products,
  scanCode,
  selectedProductId,
  setLinePrice,
}: SaleCartTableProps) {
  const { t } = useI18n();
  const selectedProduct = products.find(
    (entry) => entry.id === selectedProductId
  );
  const suggestions = useMemo(
    () =>
      selectedProductId || !scanCode.trim()
        ? []
        : rankProductMatches(products, scanCode).slice(0, 8),
    [products, scanCode, selectedProductId]
  );

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>{t("pos.cart")}</CardTitle>
        <Badge className="font-mono font-normal" variant="outline">
          Ctrl+Enter
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="bg-muted/30 space-y-3 rounded-lg border p-3">
          <p className="text-sm font-medium">{t("pos.addProduct")}</p>
          <div className="flex flex-wrap items-end gap-3">
            <Field className="min-w-48 flex-1">
              <Label htmlFor={ids.scan}>{t("pos.searchProduct")}</Label>
              <div className="relative">
                <Input
                  autoComplete="off"
                  autoFocus
                  id={ids.scan}
                  onChange={(event) => onScanCodeChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      onAddToCart();
                    }
                  }}
                  placeholder={t("pos.searchProduct")}
                  role="combobox"
                  value={scanCode}
                />
                {suggestions.length > 0 ? (
                  <div
                    className="bg-popover absolute top-full z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-2xl border p-1 shadow-md"
                    id={`${ids.scan}-listbox`}
                    role="listbox"
                  >
                    {suggestions.map((product) => (
                      <button
                        className="hover:bg-muted flex w-full flex-col rounded-xl px-3 py-2 text-left text-sm"
                        key={product.id}
                        onClick={() => {
                          onSelectProduct(product);
                        }}
                        role="option"
                        type="button"
                      >
                        <span className="truncate">{product.name}</span>
                        {product.sku ? (
                          <span className="text-muted-foreground truncate font-mono text-xs">
                            {product.sku}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </Field>
            <Field className="w-24">
              <Label htmlFor={ids.qty}>{t("common.qty")}</Label>
              <NumberInput
                id={ids.qty}
                max={maxAddQty && maxAddQty > 0 ? maxAddQty : undefined}
                min={1}
                onValueChange={onAddQtyChange}
                step={1}
                value={lineQty}
              />
              {selectedProductId && maxAddQty !== undefined ? (
                <p className="text-muted-foreground text-xs">
                  {t("products.onHand")}: {maxAddQty}
                </p>
              ) : null}
            </Field>
            <Field className="w-28">
              <Label htmlFor={ids.price}>
                {selectedProduct
                  ? t("pos.unitPriceIn", {
                      currency: currencyLabel(selectedProduct.currency),
                    })
                  : t("pos.unitPrice")}
              </Label>
              <NumberInput
                id={ids.price}
                min={0}
                onValueChange={setLinePrice}
                step="any"
                value={linePrice}
              />
            </Field>
            <Button
              className="w-full sm:w-auto"
              data-icon="inline-start"
              disabled={selectedProductId !== "" && maxAddQty === 0}
              onClick={onAddToCart}
              type="button"
            >
              <Plus aria-hidden />
              {t("common.add")}
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            {t("sales.checkout.addHint")}
          </p>
        </div>

        <div className="overflow-x-auto">
          <Table className="min-w-[480px]">
            <TableHeader>
              <TableRow>
                <TableHead>{t("pos.pickProduct")}</TableHead>
                <TableHead>{t("common.qty")}</TableHead>
                <TableHead>{t("common.price")}</TableHead>
                <TableHead>{t("common.lineTotal")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {cart.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="text-muted-foreground py-8 text-center"
                    colSpan={5}
                  >
                    {t("pos.cartEmpty")}
                  </TableCell>
                </TableRow>
              ) : (
                cart.map((line) => {
                  const product = products.find(
                    (entry) => entry.id === line.productId
                  );
                  const lineMaxQty = product
                    ? availableSaleQty(
                        product.on_hand_qty,
                        cart,
                        line.productId,
                        line.key
                      )
                    : undefined;

                  return (
                    <TableRow key={line.key}>
                      <TableCell>
                        <div>{line.name}</div>
                        {line.batchLabel ? (
                          <div className="text-muted-foreground font-mono text-xs">
                            {line.batchLabel}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <NumberInput
                          aria-label={t("common.qty")}
                          className="w-16"
                          max={
                            lineMaxQty && lineMaxQty > 0
                              ? lineMaxQty
                              : undefined
                          }
                          min={1}
                          onValueChange={(qty) => {
                            onUpdateLineQty(line.key, qty > 0 ? qty : 1);
                          }}
                          step={1}
                          value={line.qty}
                        />
                      </TableCell>
                      <TableCell>
                        {formatMoney(line.unitPrice, line.currency)}
                      </TableCell>
                      <TableCell>
                        {formatMoney(
                          lineAmount(line.qty, line.unitPrice),
                          line.currency
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          className="text-destructive h-auto px-0"
                          onClick={() => {
                            onRemoveLine(line.key);
                          }}
                          size="sm"
                          type="button"
                          variant="link"
                        >
                          {t("common.delete")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
