const CHECKLIST_DISMISSED_KEY = "mudir-checklist-dismissed";

export function isChecklistDismissed(): boolean {
  return localStorage.getItem(CHECKLIST_DISMISSED_KEY) === "1";
}

export function dismissChecklist(): void {
  localStorage.setItem(CHECKLIST_DISMISSED_KEY, "1");
}

export function resetChecklistDismissed(): void {
  localStorage.removeItem(CHECKLIST_DISMISSED_KEY);
}
