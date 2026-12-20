import { z } from "zod";
import {
  hashPassword,
  normalizeEmail,
  verifyPassword,
} from "@/domain/auth/password";
import {
  generateRecoveryCode,
  isRecoveryCodeShape,
  normalizeRecoveryCode,
} from "@/domain/auth/recovery-code";
import { resetOwnerPasswordSchema } from "@/domain/auth/schemas";
import type { StoredSession } from "@/domain/auth/session";
import {
  createSessionExpiry,
  getStoredSession,
  setStoredSession,
} from "@/domain/auth/session";
import type { Role } from "@/domain/types";
import { loadAppDatabase } from "@/lib/app-db";
import { appendAuditLog } from "@/lib/audit-log";
import { runInTransaction } from "@/lib/run-in-transaction";
import { isMudirDesktop } from "@/lib/runtime";

const userRowSchema = z.object({
  created_at: z.string(),
  email: z.string().nullable().optional(),
  id: z.string(),
  is_active: z.coerce.number(),
  must_change_password: z.coerce.number().optional(),
  name: z.string(),
  password_hash: z.string().nullable().optional(),
  pin_hash: z.string().optional(),
  recovery_code_hash: z.string().nullable().optional(),
  role: z.string(),
});

export interface UserRow {
  createdAt: string;
  email?: string;
  id: string;
  isActive: boolean;
  mustChangePassword: boolean;
  name: string;
  role: Role;
}

function rowToUser(row: z.infer<typeof userRowSchema>): UserRow {
  return {
    createdAt: row.created_at,
    email: row.email ?? undefined,
    id: row.id,
    isActive: row.is_active === 1,
    mustChangePassword: row.must_change_password === 1,
    name: row.name,
    role: row.role as Role,
  };
}

const USER_SELECT =
  "SELECT id, name, role, pin_hash, email, password_hash, recovery_code_hash, is_active, must_change_password, created_at FROM users";

type Db = Awaited<ReturnType<typeof loadAppDatabase>>;

/** Makes a fresh recovery code for `userId`, stores its hash, returns the code. */
async function storeNewRecoveryCode(db: Db, userId: string): Promise<string> {
  const code = generateRecoveryCode();
  const hash = await hashPassword(normalizeRecoveryCode(code));
  await db.execute("UPDATE users SET recovery_code_hash = $1 WHERE id = $2", [
    hash,
    userId,
  ]);
  return code;
}

export async function hasPasswordUsers(): Promise<boolean> {
  if (!isMudirDesktop()) {
    return false;
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    "SELECT id FROM users WHERE role = 'owner' AND is_active = 1 AND password_hash IS NOT NULL AND password_hash != '' LIMIT 1"
  );
  return Array.isArray(raw) && raw.length > 0;
}

export async function verifyCredentials(
  email: string,
  password: string
): Promise<UserRow | null> {
  if (!isMudirDesktop()) {
    return {
      createdAt: new Date().toISOString(),
      email: normalizeEmail(email),
      id: "default-owner",
      isActive: true,
      mustChangePassword: false,
      name: "Owner",
      role: "owner",
    };
  }
  const normalized = normalizeEmail(email);
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    // One account per shop: only the owner can sign in. Cashier rows from
    // older versions stay in the table but are not accepted.
    `${USER_SELECT} WHERE email = $1 AND role = 'owner' AND is_active = 1 LIMIT 1`,
    [normalized]
  );
  const rows = z.array(userRowSchema).parse(raw);
  const [row] = rows;
  if (!row?.password_hash) {
    return null;
  }
  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) {
    return null;
  }
  const now = new Date().toISOString();
  await db.execute("UPDATE users SET last_login_at = $1 WHERE id = $2", [
    now,
    row.id,
  ]);
  return rowToUser(row);
}

/**
 * Creates (or, when setup is re-run, updates) the owner account and gives it
 * a new recovery code, which the setup screen shows once.
 */
export async function upsertOwnerAccount(input: {
  email: string;
  name: string;
  password: string;
}): Promise<{ id: string; recoveryCode: string }> {
  if (!isMudirDesktop()) {
    throw new Error("common.db.tauriOnly");
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `${USER_SELECT} WHERE role = 'owner' AND is_active = 1 LIMIT 1`
  );
  const rows = z.array(userRowSchema).parse(raw);
  const [existing] = rows;
  const passwordHash = await hashPassword(input.password);
  const email = normalizeEmail(input.email);
  const now = new Date().toISOString();

  if (existing) {
    await db.execute(
      "UPDATE users SET name = $1, email = $2, password_hash = $3, must_change_password = 0 WHERE id = $4",
      [input.name.trim(), email, passwordHash, existing.id]
    );
    return {
      id: existing.id,
      recoveryCode: await storeNewRecoveryCode(db, existing.id),
    };
  }

  const id = crypto.randomUUID();
  await db.execute(
    `INSERT INTO users (id, name, role, pin_hash, email, password_hash, is_active, must_change_password, created_at)
     VALUES ($1, $2, 'owner', '', $3, $4, 1, 0, $5)`,
    [id, input.name.trim(), email, passwordHash, now]
  );
  return { id, recoveryCode: await storeNewRecoveryCode(db, id) };
}

/** Whether this owner has a recovery code (older installs may not). */
export async function hasRecoveryCode(userId: string): Promise<boolean> {
  if (!isMudirDesktop()) {
    return false;
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    "SELECT id FROM users WHERE id = $1 AND recovery_code_hash IS NOT NULL AND recovery_code_hash != '' LIMIT 1",
    [userId]
  );
  return Array.isArray(raw) && raw.length > 0;
}

/**
 * Replaces the signed-in owner's recovery code. Settings is open to every
 * signed-in user, so the owner's password is asked for again.
 */
export async function renewRecoveryCode(input: {
  password: string;
  userId: string;
}): Promise<string> {
  if (!isMudirDesktop()) {
    throw new Error("common.db.tauriOnly");
  }
  const db = await loadAppDatabase();
  const rows = z
    .array(userRowSchema)
    .parse(
      await db.select<unknown>(
        `${USER_SELECT} WHERE id = $1 AND role = 'owner' AND is_active = 1 LIMIT 1`,
        [input.userId]
      )
    );
  const [owner] = rows;
  if (!owner) {
    throw new Error("settings.recoveryCodeOwnerOnly");
  }
  const valid = await verifyPassword(input.password, owner.password_hash ?? "");
  if (!valid) {
    throw new Error("settings.recoveryCodeWrongPassword");
  }
  let code = "";
  await runInTransaction(async (tx) => {
    code = await storeNewRecoveryCode(tx, owner.id);
    await appendAuditLog(tx, {
      action: "auth.recovery_code_renewed",
      actorUserId: owner.id,
      entity: "user",
      entityId: owner.id,
    });
  });
  return code;
}

const findOwnerByRecoveryCode = async (
  db: Db,
  normalizedCode: string
): Promise<z.infer<typeof userRowSchema> | undefined> => {
  const owners = z
    .array(userRowSchema)
    .parse(
      await db.select<unknown>(
        `${USER_SELECT} WHERE role = 'owner' AND is_active = 1 AND recovery_code_hash IS NOT NULL ORDER BY created_at`
      )
    );
  for (const owner of owners) {
    // Sequential on purpose: usually one owner, and bcrypt is slow by design.
    // biome-ignore lint/performance/noAwaitInLoops: see above
    if (await verifyPassword(normalizedCode, owner.recovery_code_hash ?? "")) {
      return owner;
    }
  }
  return undefined;
};

/**
 * Forgotten owner password. The app is offline, so there is no email reset:
 * the recovery code from setup proves the person is the owner. The used code
 * is replaced, and the new one is returned so the owner can write it down.
 */
export async function resetOwnerPassword(raw: unknown): Promise<{
  email: string;
  recoveryCode: string;
}> {
  if (!isMudirDesktop()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = resetOwnerPasswordSchema.parse(raw);
  const normalizedCode = normalizeRecoveryCode(input.recoveryCode);
  if (!isRecoveryCodeShape(normalizedCode)) {
    throw new Error("auth.reset.codeMismatch");
  }
  const db = await loadAppDatabase();
  const owner = await findOwnerByRecoveryCode(db, normalizedCode);
  if (!owner) {
    throw new Error("auth.reset.codeMismatch");
  }
  const passwordHash = await hashPassword(input.newPassword);
  let recoveryCode = "";
  await runInTransaction(async (tx) => {
    await tx.execute(
      "UPDATE users SET password_hash = $1, must_change_password = 0 WHERE id = $2",
      [passwordHash, owner.id]
    );
    recoveryCode = await storeNewRecoveryCode(tx, owner.id);
    await appendAuditLog(tx, {
      action: "auth.owner_password_reset",
      actorUserId: owner.id,
      entity: "user",
      entityId: owner.id,
    });
  });
  return { email: owner.email ?? "", recoveryCode };
}

export type StoredOperator = Pick<UserRow, "id" | "name" | "role" | "email">;

export function getStoredOperator(): StoredOperator | null {
  const session = getStoredSession();
  if (!session) {
    return null;
  }
  return {
    email: session.email,
    id: session.id,
    name: session.name,
    role: session.role,
  };
}

export function setStoredOperator(op: StoredOperator | null): void {
  if (!op) {
    setStoredSession(null);
    return;
  }
  setStoredSession(
    {
      email: op.email ?? "",
      expiresAt: createSessionExpiry(false),
      id: op.id,
      name: op.name,
      role: op.role,
    },
    false
  );
}

export function loginSession(user: UserRow, remember: boolean): StoredSession {
  const session: StoredSession = {
    email: user.email ?? "",
    expiresAt: createSessionExpiry(remember),
    id: user.id,
    name: user.name,
    role: user.role,
  };
  setStoredSession(session, remember);
  return session;
}

export function requireOperatorId(): string {
  const stored = getStoredSession();
  if (stored?.id) {
    return stored.id;
  }
  if (!isMudirDesktop()) {
    return "default-owner";
  }
  throw new Error("validation.loginRequired");
}
