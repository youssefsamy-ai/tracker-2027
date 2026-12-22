import { createBackup } from "./backup";
import { localDate } from "./dates";
import { setMeta } from "./db";

export const LAST_BACKUP_KEY = "lastBackupAt";

/** The file goes straight to the user's downloads. Nothing is uploaded. */
export function saveFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function downloadBackup() {
  const backup = await createBackup();
  saveFile(`tracker-2027-backup-${localDate()}.json`, JSON.stringify(backup, null, 2), "application/json");
  await setMeta(LAST_BACKUP_KEY, backup.exportedAt);
}
