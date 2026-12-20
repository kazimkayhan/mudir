import { describe, expect, test as it } from "vitest";
import { updateSaleAtomic } from "@/domain/sales/update-sale";
import type { MutableSaleStore, SaleRecord } from "@/domain/types";

function storeWithSale(options: {
  changeAmount?: number;
  customerId?: string;
  lines: { productId: string; quantity: number; unitPrice: number }[];
  paidAmount?: number;
}): MutableSaleStore {
  const saleId = "sale_1";
  const sale: SaleRecord = {
    cashierId: "u1",
    changeAmount: options.changeAmount ?? 0,
    createdAt: "2024-01-01T00:00:00.000Z",
    customerId: options.customerId,
    discountAmount: 0,
    id: saleId,
    paidAmount: options.paidAmount ?? 100,
    subtotal: 100,
    taxAmount: 0,
    totalAmount: 100,
  };
  return {
    auditLogs: [],
    payments: [],
    products: new Map([
      ["p1", { id: "p1", name: "Item", onHandQty: 10 }],
      ["p2", { id: "p2", name: "Other", onHandQty: 5 }],
    ]),
    saleItems: new Map([
      [
        saleId,
        options.lines.map((line) => ({
          ...line,
          saleId,
        })),
      ],
    ]),
    sales: [sale],
    stockMovements: [],
  };
}

describe("updateSaleAtomic", () => {
  it("keeps a sale paid when its total is edited down after change was given", () => {
    // Customer paid 120 for a 100 sale and got 20 back: stored applied = 100.
    const store = storeWithSale({
      changeAmount: 20,
      lines: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 100,
    });

    const result = updateSaleAtomic(
      store,
      {
        discountAmount: 0,
        items: [{ productId: "p1", quantity: 2, unitPrice: 45 }],
        saleId: "sale_1",
        taxAmount: 0,
      },
      "u1"
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(store.sales[0]?.totalAmount).toBe(90);
    expect(result.balanceDue).toBe(0);
    expect(result.paymentStatus).toBe("paid");
  });

  it("updates totals and recalculates balance", () => {
    const store = storeWithSale({
      customerId: "c1",
      lines: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 50,
    });

    const result = updateSaleAtomic(
      store,
      {
        customerId: "c1",
        discountAmount: 0,
        items: [{ productId: "p1", quantity: 2, unitPrice: 60 }],
        saleId: "sale_1",
        taxAmount: 0,
      },
      "u1"
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(store.sales[0]?.totalAmount).toBe(120);
    expect(result.balanceDue).toBe(70);
    expect(result.paymentStatus).toBe("partial");
  });

  it("restores stock when quantity is reduced", () => {
    const store = storeWithSale({
      lines: [{ productId: "p1", quantity: 4, unitPrice: 25 }],
      paidAmount: 100,
    });

    const result = updateSaleAtomic(
      store,
      {
        customerId: null,
        discountAmount: 0,
        items: [{ productId: "p1", quantity: 2, unitPrice: 25 }],
        saleId: "sale_1",
        taxAmount: 0,
      },
      "u1"
    );

    expect(result.ok).toBe(true);
    expect(store.products.get("p1")?.onHandQty).toBe(12);
    expect(store.stockMovements).toHaveLength(1);
    expect(store.stockMovements[0]?.quantityDelta).toBe(2);
  });

  it("rejects edit when insufficient stock for increased quantity", () => {
    const store = storeWithSale({
      lines: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 100,
    });
    store.products.set("p1", { id: "p1", name: "Item", onHandQty: 1 });

    const result = updateSaleAtomic(
      store,
      {
        customerId: null,
        discountAmount: 0,
        items: [{ productId: "p1", quantity: 5, unitPrice: 50 }],
        saleId: "sale_1",
        taxAmount: 0,
      },
      "u1"
    );

    expect(result.ok).toBe(false);
    expect(store.sales[0]?.totalAmount).toBe(100);
  });

  it("requires customer when balance remains after edit", () => {
    const store = storeWithSale({
      lines: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
      paidAmount: 0,
    });

    const result = updateSaleAtomic(
      store,
      {
        customerId: null,
        discountAmount: 0,
        items: [{ productId: "p1", quantity: 2, unitPrice: 50 }],
        saleId: "sale_1",
        taxAmount: 0,
      },
      "u1"
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toBe("validation.customerRequiredForPartial");
  });
});
