import { beforeEach, describe, expect, test as it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
const loadAppDatabase = vi.fn().mockResolvedValue({});
vi.mock("@/lib/app-db", () => ({ loadAppDatabase }));

const { runInTransaction } = await import("@/lib/run-in-transaction");

describe("runInTransaction", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockImplementation((command: string) => {
      if (command === "db_tx_begin") {
        return Promise.resolve("tx-1");
      }
      if (command === "db_tx_execute") {
        return Promise.resolve({ lastInsertId: 0, rowsAffected: 1 });
      }
      return Promise.resolve(undefined);
    });
  });

  it("runs every step on the same transaction and commits", async () => {
    await runInTransaction(async (db) => {
      await db.execute("UPDATE products SET on_hand_qty = 1 WHERE id = $1", [
        "p1",
      ]);
    });
    const commands = invoke.mock.calls.map(([command]) => command);
    expect(commands).toEqual(["db_tx_begin", "db_tx_execute", "db_tx_commit"]);
    expect(invoke.mock.calls[1]?.[1]).toMatchObject({ txId: "tx-1" });
  });

  it("rolls back and rethrows when a step fails", async () => {
    await expect(
      runInTransaction(() => Promise.reject(new Error("boom")))
    ).rejects.toThrow("boom");
    const commands = invoke.mock.calls.map(([command]) => command);
    expect(commands).toEqual(["db_tx_begin", "db_tx_rollback"]);
  });
});
