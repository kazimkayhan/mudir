import { z } from "zod";
import { loadAppDatabase } from "@/lib/app-db";
import { isMudirDesktop } from "@/lib/runtime";
import {
  readStoredBusinessSettings,
  writeStoredBusinessSettings,
} from "@/lib/settings-storage";

/**
 * Mudir runs one shop with one owner account, so there is no company or
 * store profile. Only whether setup has finished is read from
 * `business_settings`; the older profile columns stay in the table unused.
 */
export interface BusinessSettings {
  onboardingCompleted: boolean;
}

const settingsRowSchema = z.object({
  onboarding_completed: z.coerce.number(),
});

export const DEFAULT_SETTINGS: BusinessSettings = {
  onboardingCompleted: false,
};

export async function getBusinessSettings(): Promise<BusinessSettings> {
  if (!isMudirDesktop()) {
    return readStoredBusinessSettings() ?? DEFAULT_SETTINGS;
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    "SELECT onboarding_completed FROM business_settings WHERE id = 'default'"
  );
  const [row] = z.array(settingsRowSchema).parse(raw);
  return row
    ? { onboardingCompleted: row.onboarding_completed === 1 }
    : DEFAULT_SETTINGS;
}

/** Marks first-run setup as done. Every other column keeps its default. */
export async function completeOnboarding(): Promise<void> {
  if (!isMudirDesktop()) {
    writeStoredBusinessSettings({ onboardingCompleted: true });
    return;
  }
  const db = await loadAppDatabase();
  await db.execute(
    `INSERT INTO business_settings (id, onboarding_completed, updated_at)
     VALUES ('default', 1, $1)
     ON CONFLICT(id) DO UPDATE SET onboarding_completed = 1, updated_at = excluded.updated_at`,
    [new Date().toISOString()]
  );
}

export async function getSchemaVersion(): Promise<number> {
  if (!isMudirDesktop()) {
    return 0;
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    "SELECT value FROM schema_meta WHERE key = 'version'"
  );
  const rows = z.array(z.object({ value: z.string() })).parse(raw);
  const v = rows[0]?.value;
  return v ? Number.parseInt(v, 10) : 8;
}
