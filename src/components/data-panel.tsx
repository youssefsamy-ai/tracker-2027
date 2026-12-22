"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import {
  applyImport, deleteAllData, getUndoSnapshot, parseBackup, planImport, undoImport,
  type Backup, type ImportMode, type TablePlan,
} from "@/lib/backup";
import { getMeta } from "@/lib/db";
import { downloadBackup, LAST_BACKUP_KEY } from "@/lib/download";
import { TABLE_LABELS } from "@/lib/schema";
import { ConfirmDialog } from "./confirm-dialog";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });
const total = (plan: TablePlan[], key: "current" | "incoming" | "added" | "same" | "conflicts") => plan.reduce((sum, row) => sum + row[key], 0);

type Review = { fileName: string; backup: Backup; plan: TablePlan[] };
type Message = { kind: "ok" | "error"; lines: string[] };

export function DataPanel() {
  const lastBackup = useLiveQuery(() => getMeta<string>(LAST_BACKUP_KEY));
  const undo = useLiveQuery(getUndoSnapshot);
  const persisted = useLiveQuery(async () => (await navigator.storage?.persisted?.()) ?? null);
  const [protectedNow, setProtectedNow] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [mode, setMode] = useState<ImportMode>("merge-keep-mine");
  const [confirming, setConfirming] = useState<"replace" | "undo" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function run(action: () => Promise<Message | null>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch (error) {
      setMessage({ kind: "error", lines: ["That didn't work, and your records were not changed.", error instanceof Error ? error.message : String(error)] });
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  }
  const ok = (line: string): Message => ({ kind: "ok", lines: [line] });

  const readFile = (file: File) =>
    run(async () => {
      setReview(null);
      const result = parseBackup(await file.text());
      if (!result.ok) return { kind: "error", lines: ["This file wasn't imported, and your records were not changed.", ...result.errors] };
      setMode("merge-keep-mine");
      setReview({ fileName: file.name, backup: result.backup, plan: await planImport(result.backup) });
      return null;
    });

  const importNow = () =>
    run(async () => {
      if (!review) return null;
      await applyImport(review.backup, mode);
      setReview(null);
      return ok("Backup imported. You can undo this below until your next import.");
    });

  const protect = () =>
    run(async () => {
      const granted = (await navigator.storage?.persist?.()) ?? false;
      setProtectedNow(granted);
      return granted
        ? ok("Storage protected. Your browser won't clear it automatically.")
        : { kind: "error", lines: ["Your browser declined for now. Installing the app or using it more often usually helps. Keep exporting backups."] };
    });

  const isProtected = protectedNow || persisted === true;
  const conflicts = review ? total(review.plan, "conflicts") : 0;

  return (
    <section id="data" aria-labelledby="data-heading" className="scroll-mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 id="data-heading" className="text-xl font-bold">Backup and restore</h2>
      <p className="mt-2 max-w-prose">
        Your records live only in this browser on this device. They don&apos;t sync, and clearing site data deletes them.
        Export a backup regularly, and use it to move to another device.
      </p>
      <p className="mt-2 text-muted">
        {lastBackup ? `Last exported ${when(lastBackup)}.` : "No backup exported from this browser yet."} Backup files aren&apos;t
        encrypted, so keep them somewhere private.
      </p>

      <div className="mt-5 flex flex-wrap gap-3">
        <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await downloadBackup(); return ok("Backup exported. Check your downloads folder."); })}>
          <Download size={18} aria-hidden /> Export backup
        </button>
        <button className="btn" disabled={busy} onClick={() => fileInput.current?.click()}>
          <Upload size={18} aria-hidden /> Import backup
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label="Backup file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void readFile(file);
          }}
        />
      </div>

      <div role={message?.kind === "error" ? "alert" : "status"}>
        {message && (
          <div className={`mt-4 rounded-lg border p-3 ${message.kind === "error" ? "border-danger text-danger" : "border-accent bg-accent-soft"}`}>
            {message.lines.map((line) => <p key={line}>{line}</p>)}
          </div>
        )}
      </div>

      {review && (
        <div className="mt-5 rounded-xl border border-field p-4">
          <h3 className="font-semibold">Review before importing</h3>
          <p className="text-muted break-words">{review.fileName}, exported {when(review.backup.exportedAt)}</p>
          <table className="my-4 w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="py-1 font-semibold">Records</th>
                <th className="text-right font-semibold">New</th>
                <th className="text-right font-semibold">Different</th>
                <th className="text-right font-semibold">Identical</th>
              </tr>
            </thead>
            <tbody>
              {review.plan.filter((row) => row.incoming).map((row) => (
                <tr key={row.table} className="border-b border-line tabular-nums">
                  <th className="py-1 text-left font-normal">{TABLE_LABELS[row.table]}</th>
                  <td className="text-right">{row.added}</td>
                  <td className="text-right">{row.conflicts}</td>
                  <td className="text-right">{row.same}</td>
                </tr>
              ))}
              {total(review.plan, "incoming") === 0 && <tr><td colSpan={4} className="py-2">This backup has no records.</td></tr>}
            </tbody>
          </table>
          <fieldset className="space-y-1">
            <legend className="mb-1 font-semibold">How should this be imported?</legend>
            {([
              ["merge-keep-mine", "Merge, keep my version", `Adds new records. Where the two differ (${conflicts}), nothing here changes.`],
              ["merge-use-backup", "Merge, use the backup's version", `Adds new records. Where the two differ (${conflicts}), the backup overwrites yours.`],
              ["replace", "Replace everything", `Removes all ${total(review.plan, "current")} records here and restores the backup exactly.`],
            ] as const).map(([value, label, detail]) => (
              <label key={value} className="flex cursor-pointer gap-3 rounded-lg p-2 hover:bg-accent-soft">
                <input type="radio" name="import-mode" className="mt-1 size-4 shrink-0 accent-accent" checked={mode === value} onChange={() => setMode(value)} />
                <span><span className="font-medium">{label}</span><span className="block text-sm text-muted">{detail}</span></span>
              </label>
            ))}
          </fieldset>
          <div className="mt-4 flex flex-wrap gap-3">
            <button className="btn btn-primary" disabled={busy} onClick={() => (mode === "replace" ? setConfirming("replace") : importNow())}>
              {mode === "replace" ? "Replace everything" : "Merge backup"}
            </button>
            <button className="btn" disabled={busy} onClick={() => setReview(null)}>Cancel</button>
          </div>
        </div>
      )}

      <div className="mt-6 space-y-4 border-t border-line pt-5">
        {undo && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>You imported a backup on {when(undo.savedAt)}.</p>
            <button className="btn" disabled={busy} onClick={() => setConfirming("undo")}>Undo import</button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-md">{isProtected ? "Storage is protected from automatic clearing." : "Your browser may clear this data if the device runs low on space."}</p>
          {!isProtected && <button className="btn" disabled={busy} onClick={protect}>Protect storage</button>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>Remove every record and setting from this browser.</p>
          <button className="btn btn-danger" disabled={busy} onClick={() => setConfirming("delete")}>Delete all data</button>
        </div>
      </div>

      {confirming === "replace" && review && (
        <ConfirmDialog title="Replace everything?" confirmLabel="Replace everything" busy={busy} onConfirm={importNow} onCancel={() => setConfirming(null)}>
          <p>All {total(review.plan, "current")} records in this browser will be replaced by the {total(review.plan, "incoming")} in this backup.</p>
          <p>You can undo this until your next import.</p>
        </ConfirmDialog>
      )}
      {confirming === "undo" && undo && (
        <ConfirmDialog
          title="Undo the last import?"
          confirmLabel="Undo import"
          busy={busy}
          onConfirm={() => run(async () => { await undoImport(); return ok("Import undone."); })}
          onCancel={() => setConfirming(null)}
        >
          <p>Everything returns to how it was on {when(undo.savedAt)}. Changes you made after that will be lost.</p>
        </ConfirmDialog>
      )}
      {confirming === "delete" && (
        <ConfirmDialog
          title="Delete all data?"
          confirmLabel="Delete all data"
          busy={busy}
          onConfirm={() => run(async () => { await deleteAllData(); setReview(null); return ok("All data deleted."); })}
          onCancel={() => setConfirming(null)}
        >
          <p>This permanently deletes every record and setting in this browser. It can&apos;t be undone.</p>
          <p>Without an exported backup, there is no way to get them back.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
