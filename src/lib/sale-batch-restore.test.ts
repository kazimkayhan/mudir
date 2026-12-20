import { describe, expect, test as it, vi } from "vitest";
import { restoreSaleBatchAllocations } from "@/lib/sale-batch-restore";

describe("restoreSaleBatchAllocations", () => {
  it("adds each allocation back to its batch and groups picks by product", async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const select = vi.fn().mockResolvedValue([
      { batch_id: "b1", product_id: "p1", quantity: 3 },
      { batch_id: "b2", product_id: "p1", quantity: 2 },
      { batch_id: "b3", product_id: "p2", quantity: 1 },
    ]);

    const picks = await restoreSaleBatchAllocations(
      { execute, select },
      "sale-1"
    );

    expect(select).toHaveBeenCalledWith(expect.any(String), ["sale-1"]);
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute).toHaveBeenNthCalledWith(1, expect.any(String), [3, "b1"]);
    expect(execute.mock.calls[0]?.[0]).toContain("qty_on_hand + $1");
    expect(execute.mock.calls[0]?.[0]).toContain("'depleted' THEN 'available'");
    expect(picks.get("p1")).toEqual([
      { batchId: "b1", quantity: 3 },
      { batchId: "b2", quantity: 2 },
    ]);
    expect(picks.get("p2")).toEqual([{ batchId: "b3", quantity: 1 }]);
  });

  it("does nothing for a sale without batch allocations", async () => {
    const execute = vi.fn();
    const select = vi.fn().mockResolvedValue([]);

    const picks = await restoreSaleBatchAllocations(
      { execute, select },
      "sale-2"
    );

    expect(execute).not.toHaveBeenCalled();
    expect(picks.size).toBe(0);
  });
});
