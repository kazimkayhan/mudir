import { describe, expect, test as it } from "vitest";
import { createSaleAtomic } from "@/domain/sales/create-sale";
import type { MutableSaleStore } from "@/domain/types";

function emptyStore(): MutableSaleStore {
  return {
    auditLogs: [],
    payments: [],
    products: new Map(),
    saleItems: new Map(),
    sales: [],
    stockMovements: [],
  };
}

describe("createSaleAtomic", () => {
  it("commits sale, stock, payment, audit together", () => {
    const store = emptyStore();
    store.products.set("p1", { id: "p1", name: "Item", onHandQty: 10 });

    const result = createSaleAtomic(store, {
      cashierId: "u1",
      discountAmount: 0,
      items: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 100,
      taxAmount: 0,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(store.sales).toHaveLength(1);
    expect(store.products.get("p1")?.onHandQty).toBe(8);
    expect(store.stockMovements).toHaveLength(1);
    expect(store.payments).toHaveLength(1);
    expect(store.auditLogs).toHaveLength(1);
    expect(store.saleItems.get(result.sale.id)?.length).toBe(1);
  });

  it("rolls back completely on insufficient stock", () => {
    const store = emptyStore();
    store.products.set("p1", { id: "p1", name: "Item", onHandQty: 1 });

    const before = {
      audLen: store.auditLogs.length,
      movLen: store.stockMovements.length,
      payLen: store.payments.length,
      qty: store.products.get("p1")?.onHandQty,
      salesLen: store.sales.length,
    };

    const result = createSaleAtomic(store, {
      cashierId: "u1",
      discountAmount: 0,
      items: [
        { productId: "p1", quantity: 1, unitPrice: 30 },
        { productId: "p1", quantity: 2, unitPrice: 35 },
      ],
      paidAmount: 100,
      taxAmount: 0,
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("expected sale to fail");
    }
    expect(result.error).toContain("validation.insufficientStockDetail");
    expect(result.error).toContain("Item");
    expect(store.sales.length).toBe(before.salesLen);
    expect(store.stockMovements.length).toBe(before.movLen);
    expect(store.payments.length).toBe(before.payLen);
    expect(store.auditLogs.length).toBe(before.audLen);
    expect(store.products.get("p1")?.onHandQty).toBe(before.qty);
  });

  it("stores applied amount on full payment, not gross tender", () => {
    const store = emptyStore();
    store.products.set("p1", { id: "p1", name: "Item", onHandQty: 10 });

    const result = createSaleAtomic(store, {
      cashierId: "u1",
      discountAmount: 0,
      items: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 150,
      taxAmount: 0,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected sale to succeed");
    }
    expect(result.sale.totalAmount).toBe(100);
    expect(result.sale.paidAmount).toBe(100);
    expect(result.sale.changeAmount).toBe(50);
  });

  it("allows partial payment without customer", () => {
    const store = emptyStore();
    store.products.set("p1", { id: "p1", name: "Item", onHandQty: 10 });

    const result = createSaleAtomic(store, {
      cashierId: "u1",
      discountAmount: 0,
      items: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 50,
      taxAmount: 0,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected sale to succeed");
    }
    expect(result.sale.totalAmount).toBe(100);
    expect(result.sale.paidAmount).toBe(50);
    expect(result.sale.customerId).toBeUndefined();
  });

  it("allows partial payment with customer", () => {
    const store = emptyStore();
    store.products.set("p1", { id: "p1", name: "Item", onHandQty: 10 });

    const result = createSaleAtomic(store, {
      cashierId: "u1",
      customerId: "c1",
      discountAmount: 0,
      items: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 50,
      taxAmount: 0,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected sale to succeed");
    }
    expect(store.payments[0]?.amount).toBe(50);
  });

  it("allows full installment sale with customer and zero payment", () => {
    const store = emptyStore();
    store.products.set("p1", { id: "p1", name: "Item", onHandQty: 10 });

    const result = createSaleAtomic(store, {
      cashierId: "u1",
      customerId: "c1",
      discountAmount: 0,
      items: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 0,
      taxAmount: 0,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected sale to succeed");
    }
    expect(result.sale.totalAmount).toBe(100);
    expect(result.sale.paidAmount).toBe(0);
    expect(store.payments[0]?.amount).toBe(0);
  });

  it("allows full installment sale without customer", () => {
    const store = emptyStore();
    store.products.set("p1", { id: "p1", name: "Item", onHandQty: 10 });

    const result = createSaleAtomic(store, {
      cashierId: "u1",
      discountAmount: 0,
      items: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 0,
      taxAmount: 0,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected sale to succeed");
    }
    expect(result.sale.paidAmount).toBe(0);
    expect(result.sale.totalAmount).toBe(100);
  });

  it("rounds money so fractional prices do not leave a phantom balance", () => {
    const store = emptyStore();
    store.products.set("p1", { id: "p1", name: "Item", onHandQty: 10 });

    const result = createSaleAtomic(store, {
      cashierId: "u1",
      discountAmount: 0,
      items: [{ productId: "p1", quantity: 3, unitPrice: 0.1 }],
      paidAmount: 0.3,
      taxAmount: 0,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.sale.totalAmount).toBe(0.3);
    expect(result.sale.paidAmount).toBe(0.3);
    expect(result.sale.changeAmount).toBe(0);
  });
});
