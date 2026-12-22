import { createBackup } from "./backup";
import { localDate } from "./dates";
import { setMeta } from "./db";

export const LAST_BACKUP_KEY = "lastBackupAt";

/** The file goes straight to the user's downloads. Nothing is uploaded. */
export async function downloadBackup() {
  const backup = await createBackup();
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `tracker-2027-backup-${localDate()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  await setMeta(LAST_BACKUP_KEY, backup.exportedAt);
}
