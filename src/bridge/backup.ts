import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import { setStoredSession } from "@/domain/auth/session";
import { closeAppDatabase } from "@/lib/app-db";
import { isMudirDesktop } from "@/lib/runtime";

const backupStatusSchema = z.object({
  autoEnabled: z.boolean(),
  dir: z.string(),
  lastBackupAt: z.string().nullable().optional(),
  lastBackupPath: z.string().nullable().optional(),
  todayExists: z.boolean(),
});

export type BackupStatus = z.infer<typeof backupStatusSchema>;

export async function getBackupStatus(): Promise<BackupStatus | null> {
  if (!isMudirDesktop()) {
    return null;
  }
  const raw = await invoke<unknown>("get_backup_status");
  return backupStatusSchema.parse(raw);
}

export async function createBackupBundle(destPath: string): Promise<void> {
  await invoke("create_mudir_backup_bundle", { destPath });
}

/** Closes the live connection pool first so no stale page overwrites restored data. */
export async function restoreBackupBundle(srcPath: string): Promise<void> {
  await closeAppDatabase();
  await invoke("restore_mudir_backup_bundle", { srcPath });
}

/** Restore from a raw `.db` file (same safety steps as the bundle restore). */
export async function restoreRawDatabase(srcPath: string): Promise<void> {
  await closeAppDatabase();
  await invoke("restore_mudir_database", { srcPath });
}

/** After a restore the users may differ, so sign out and reopen at login. */
export function finishRestoreSession(): void {
  setStoredSession(null);
  if (typeof window !== "undefined") {
    window.location.assign("/login");
  }
}

export function runDailyBackupIfNeeded(): Promise<string | null> {
  if (!isMudirDesktop()) {
    return Promise.resolve(null);
  }
  return invoke<string | null>("run_daily_backup_if_needed");
}

export async function setAutoDailyBackup(enabled: boolean): Promise<void> {
  if (!isMudirDesktop()) {
    return;
  }
  await invoke("set_auto_daily_backup", { enabled });
}

export async function openBackupFolder(): Promise<void> {
  if (!isMudirDesktop()) {
    return;
  }
  await invoke("open_backup_folder");
}

export function todayBackupFileName(): string {
  const date = new Date().toISOString().slice(0, 10);
  return `mudir-backup-${date}.mudir-backup`;
}
