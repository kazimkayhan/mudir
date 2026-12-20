"use client";

import { useCallback, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import type { CartLine } from "@/app/sales/types";
import type { ProductRow } from "@/bridge/products";
import { parseCurrency } from "@/domain/money/currency";
import { resolveProductFromQuery } from "@/domain/products/search";
import {
  availableSaleQty,
  exceedsAvailableStock,
  sumCartQtyForProduct,
} from "@/domain/sales/cart-stock";
import type { TranslationKey } from "@/i18n";
import { encodeLocalizedError } from "@/lib/localized-error";
import { productDisplayLabel } from "@/lib/sale-error-display";

function resolveLineQty(qty: number): number {
  return Math.max(qty, 1);
}

function resolveLinePrice(product: ProductRow, price: number): number {
  return price > 0 ? price : product.sale_price;
}

function stockError(product: ProductRow, need: number, have: number): string {
  return encodeLocalizedError("validation.insufficientStockDetail", {
    have,
    need,
    product: productDisplayLabel(product),
  });
}

export function useSaleCartActions({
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
}: {
  cart: CartLine[];
  linePrice: number;
  lineQty: number;
  products: ProductRow[];
  scanCode: string;
  setBatchPickTarget: React.Dispatch<
    React.SetStateAction<{
      price: number;
      product: ProductRow;
      qty: number;
    } | null>
  >;
  setCart: React.Dispatch<React.SetStateAction<CartLine[]>>;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  setLinePrice: React.Dispatch<React.SetStateAction<number>>;
  setLineQty: React.Dispatch<React.SetStateAction<number>>;
  setScanCode: React.Dispatch<React.SetStateAction<string>>;
  t: (key: TranslationKey) => string;
}) {
  const [selectedProductId, setSelectedProductId] = useState("");

  const selectedProduct = useMemo(
    () => products.find((entry) => entry.id === selectedProductId),
    [products, selectedProductId]
  );

  const maxAddQty = useMemo(() => {
    if (!selectedProduct) {
      return;
    }
    return availableSaleQty(
      selectedProduct.on_hand_qty,
      cart,
      selectedProduct.id
    );
  }, [cart, selectedProduct]);

  const clearAddForm = useCallback(() => {
    setScanCode("");
    setLineQty(1);
    setLinePrice(0);
    setSelectedProductId("");
  }, [setLinePrice, setLineQty, setScanCode]);

  const showProductInAddForm = useCallback(
    (product: ProductRow) => {
      setSelectedProductId(product.id);
      setScanCode(productDisplayLabel(product));
    },
    [setScanCode]
  );

  const addProductToCart = useCallback(
    (
      product: ProductRow,
      qty: number,
      price: number,
      batchPicks?: { batchId: string; quantity: number }[],
      batchLabel?: string
    ): boolean => {
      let added = false;
      flushSync(() => {
        setCart((current) => {
          if (
            exceedsAvailableStock(qty, product.on_hand_qty, current, product.id)
          ) {
            setError(
              stockError(
                product,
                sumCartQtyForProduct(current, product.id) + qty,
                product.on_hand_qty
              )
            );
            showProductInAddForm(product);
            return current;
          }
          setError(null);
          added = true;
          return [
            ...current,
            {
              batchLabel,
              batchPicks,
              currency: parseCurrency(product.currency),
              key: crypto.randomUUID(),
              name: product.name,
              productId: product.id,
              qty,
              unitPrice: price,
            },
          ];
        });
      });
      if (added) {
        clearAddForm();
      }
      return added;
    },
    [clearAddForm, setCart, setError, showProductInAddForm]
  );

  const queueProductForCart = useCallback(
    (product: ProductRow, qty: number, price: number): boolean => {
      if (product.tracking_mode === "serial") {
        if (qty !== 1) {
          setError(t("validation.serialQtyOne"));
          showProductInAddForm(product);
          return false;
        }
        if (exceedsAvailableStock(1, product.on_hand_qty, cart, product.id)) {
          setError(stockError(product, 1, product.on_hand_qty));
          showProductInAddForm(product);
          return false;
        }
        setBatchPickTarget({ price, product, qty });
        return false;
      }
      return addProductToCart(product, qty, price);
    },
    [
      addProductToCart,
      cart,
      setBatchPickTarget,
      setError,
      showProductInAddForm,
      t,
    ]
  );

  const selectProduct = useCallback(
    (product: ProductRow) => {
      setError(null);
      showProductInAddForm(product);
      setLinePrice(product.sale_price);
      const maxQty = availableSaleQty(product.on_hand_qty, cart, product.id);
      setLineQty(maxQty > 0 ? Math.min(lineQty >= 1 ? lineQty : 1, maxQty) : 1);
    },
    [cart, lineQty, setError, setLinePrice, setLineQty, showProductInAddForm]
  );

  const onSearchChange = useCallback(
    (value: string) => {
      setScanCode(value);
      setSelectedProductId("");
      setError(null);
    },
    [setError, setScanCode]
  );

  const onAddQtyChange = useCallback(
    (value: number) => {
      const qty = Math.max(value, 1);
      if (selectedProduct && maxAddQty !== undefined && qty > maxAddQty) {
        setLineQty(maxAddQty);
        showProductInAddForm(selectedProduct);
        if (maxAddQty > 0) {
          setError(
            stockError(
              selectedProduct,
              sumCartQtyForProduct(cart, selectedProduct.id) + qty,
              selectedProduct.on_hand_qty
            )
          );
        }
        return;
      }
      setError(null);
      setLineQty(qty);
    },
    [
      cart,
      maxAddQty,
      selectedProduct,
      setError,
      setLineQty,
      showProductInAddForm,
    ]
  );

  const addProduct = useCallback(
    (product: ProductRow) => {
      showProductInAddForm(product);
      const qty = resolveLineQty(lineQty);
      const price = resolveLinePrice(product, linePrice);
      const maxQty = availableSaleQty(product.on_hand_qty, cart, product.id);
      if (maxQty <= 0 || qty > maxQty) {
        setError(
          stockError(
            product,
            sumCartQtyForProduct(cart, product.id) + qty,
            product.on_hand_qty
          )
        );
        return;
      }
      setError(null);
      queueProductForCart(product, qty, price);
    },
    [
      cart,
      linePrice,
      lineQty,
      queueProductForCart,
      setError,
      showProductInAddForm,
    ]
  );

  const addToCart = useCallback(() => {
    const code = scanCode.trim();
    if (!(code || selectedProductId)) {
      setError(t("validation.productRequired"));
      return;
    }
    const product =
      products.find((entry) => entry.id === selectedProductId) ??
      resolveProductFromQuery(products, code);
    if (!product) {
      setError(t("validation.productRequired"));
      return;
    }
    addProduct(product);
  }, [addProduct, products, scanCode, selectedProductId, setError, t]);

  const removeLine = useCallback(
    (key: string) => {
      setCart((current) => current.filter((line) => line.key !== key));
    },
    [setCart]
  );

  const updateLineQty = useCallback(
    (key: string, qty: number) => {
      const nextQty = Math.max(1, qty);
      setCart((current) => {
        const line = current.find((entry) => entry.key === key);
        if (!line) {
          return current;
        }
        const product = products.find((entry) => entry.id === line.productId);
        const displayName = product ? productDisplayLabel(product) : line.name;
        if (!product) {
          setError(
            encodeLocalizedError("validation.insufficientStockDetail", {
              have: 0,
              need: nextQty,
              product: displayName,
            })
          );
          return current;
        }
        if (
          exceedsAvailableStock(
            nextQty,
            product.on_hand_qty,
            current,
            line.productId,
            key
          )
        ) {
          const otherInCart = sumCartQtyForProduct(
            current,
            line.productId,
            key
          );
          setError(
            stockError(product, otherInCart + nextQty, product.on_hand_qty)
          );
          return current;
        }
        setError(null);
        return current.map((entry) =>
          entry.key === key ? { ...entry, qty: nextQty } : entry
        );
      });
    },
    [products, setCart, setError]
  );

  return {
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
  };
}
