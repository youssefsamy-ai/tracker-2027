"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRecord, deleteRecord, updateRecord, type NewRecord } from "@/lib/db";
import { errorText } from "@/lib/notify";
import { schemas, type Rec, type TableName } from "@/lib/schema";
import { ConfirmDialog } from "./confirm-dialog";

type Draft = Record<string, unknown>;

export type Field = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "select" | "checkbox" | "custom";
  required?: boolean;
  hint?: string;
  options?: readonly { value: string; label: string }[];
  /** For selects that may be left unset. */
  emptyLabel?: string;
  /** Offered while typing; anything else is allowed too. */
  suggestions?: readonly string[];
  /** Tucked under "More details" so common entries stay quick. */
  more?: boolean;
  render?: (value: unknown, onChange: (value: unknown) => void) => React.ReactNode;
};

export type FormSpec<T extends TableName> = {
  table: T;
  /** Singular, lower case: "book" */
  noun: string;
  fields: Field[];
  /** Rules the schema can't express. Returns messages by field. */
  check?: (draft: Draft) => Record<string, string | undefined>;
  save?: (id: string | null, values: Draft) => Promise<unknown>;
  remove?: (id: string) => Promise<unknown>;
  /** What else a delete affects, shown before confirming. */
  deleteNote?: string;
};

/** Adds, edits and deletes one record of any type. Mount to open. */
export function RecordForm<T extends TableName>({ spec, record, initial, onClose }: {
  spec: FormSpec<T>; record?: Rec<T>; initial?: Partial<Rec<T>>; onClose: () => void;
}) {
  const start = { ...initial, ...record } as Draft;
  const [draft, setDraft] = useState<Draft>(start);
  const [original] = useState(() => JSON.stringify(start));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<"delete" | "discard" | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const dirty = JSON.stringify(draft) !== original;

  // A layout effect closes it before it leaves the page, which returns focus to the button that opened it.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const set = (key: string, value: unknown) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const close = () => (dirty ? setAsking("discard") : onClose());

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setFailure("");
    try {
      await action();
      onClose();
    } catch (error) {
      setFailure(`That wasn't saved. ${errorText(error)}`);
      setBusy(false);
      setAsking(null);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const stamp = new Date().toISOString();
    const result = schemas[spec.table].safeParse({ ...draft, id: record?.id ?? "new", createdAt: stamp, updatedAt: stamp });
    const found: Record<string, string | undefined> = { ...spec.check?.(draft) };
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = String(issue.path[0]);
        const value = draft[key];
        found[key] = value === undefined || value === null || value === "" ? "This field is required" : issue.message;
      }
    }
    const bad = Object.keys(found).filter((key) => found[key]);
    if (bad.length) {
      const firstField = spec.fields.find((f) => bad.includes(f.key));
      // The field must be on screen before it can take focus.
      flushSync(() => {
        setErrors(found);
        if (spec.fields.some((f) => f.more && bad.includes(f.key))) setMoreOpen(true);
      });
      if (firstField) document.getElementById(`${uid}-${firstField.key}`)?.focus();
      else setFailure(found[bad[0]!]!);
      return;
    }
    const values = Object.fromEntries(Object.entries(draft).filter(([key]) => !["id", "createdAt", "updatedAt"].includes(key)));
    void run(() =>
      spec.save ? spec.save(record?.id ?? null, values)
      : record ? updateRecord(spec.table, record.id, values as never)
      : createRecord(spec.table, values as NewRecord<T>),
    );
  }

  const control = (field: Field) => {
    const id = `${uid}-${field.key}`;
    const value = draft[field.key];
    const common = {
      id, className: "field", required: field.required,
      "aria-invalid": Boolean(errors[field.key]),
      "aria-describedby": [field.hint && `${id}-hint`, errors[field.key] && `${id}-error`].filter(Boolean).join(" ") || undefined,
    };
    switch (field.type) {
      case "textarea":
        return <textarea rows={3} {...common} value={String(value ?? "")} onChange={(e) => set(field.key, e.target.value)} />;
      case "number":
        return <input type="number" step="any" min={0} inputMode="decimal" {...common} value={(value as number | null | undefined) ?? ""} onChange={(e) => set(field.key, e.target.value === "" ? null : e.target.valueAsNumber)} />;
      case "date":
        return <input type="date" {...common} value={String(value ?? "")} onChange={(e) => set(field.key, e.target.value || null)} />;
      case "select":
        return (
          <select {...common} value={String(value ?? "")} onChange={(e) => set(field.key, e.target.value || null)}>
            {field.emptyLabel && <option value="">{field.emptyLabel}</option>}
            {field.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        );
      default:
        return (
          <>
            <input type="text" {...common} list={field.suggestions && `${id}-list`} value={String(value ?? "")} onChange={(e) => set(field.key, e.target.value)} />
            {field.suggestions && <datalist id={`${id}-list`}>{field.suggestions.map((s) => <option key={s} value={s} />)}</datalist>}
          </>
        );
    }
  };

  const showField = (field: Field) => {
    const id = `${uid}-${field.key}`;
    const wide = field.type === "textarea" || field.type === "custom" || field.type === "checkbox" || field.key === spec.fields[0]?.key;
    return (
      <div key={field.key} className={`space-y-1 ${wide ? "sm:col-span-2" : ""}`}>
        {field.type === "checkbox" ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input id={id} type="checkbox" className="size-5 accent-accent" checked={Boolean(draft[field.key])} onChange={(e) => set(field.key, e.target.checked)} aria-describedby={errors[field.key] ? `${id}-error` : undefined} />
            {field.label}
          </label>
        ) : field.type === "custom" ? (
          <fieldset id={id} tabIndex={-1}><legend className="mb-1 font-medium">{field.label}</legend>{field.render?.(draft[field.key], (v) => set(field.key, v))}</fieldset>
        ) : (
          <><label htmlFor={id} className="block font-medium">{field.label}{field.required && <span className="font-normal text-muted"> (required)</span>}</label>{control(field)}</>
        )}
        {field.hint && <p id={`${id}-hint`} className="text-sm text-muted">{field.hint}</p>}
        {errors[field.key] && <p id={`${id}-error`} className="text-sm text-danger">{errors[field.key]}</p>}
      </div>
    );
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${uid}--heading`}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!busy) close();
      }}
      className="max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-xl rounded-3xl border border-line bg-surface text-ink"
    >
      <form onSubmit={submit} noValidate>
        <h2 id={`${uid}--heading`} className="px-5 pt-5 sm:px-6">{record ? `Edit ${spec.noun}` : `Add ${spec.noun}`}</h2>
        <div className="grid gap-4 p-5 sm:grid-cols-2 sm:px-6">
          {spec.fields.filter((f) => !f.more).map(showField)}
          {spec.fields.some((f) => f.more) && (
            <details open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)} className="sm:col-span-2">
              <summary className="min-h-11 content-center font-medium underline underline-offset-4">More details</summary>
              <div className="grid gap-4 pt-2 sm:grid-cols-2">{spec.fields.filter((f) => f.more).map(showField)}</div>
            </details>
          )}
        </div>
        <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-line bg-surface px-5 py-4 sm:px-6">
          {failure && <p role="alert" className="w-full text-danger">{failure}</p>}
          <button className="btn btn-primary" disabled={busy}>Save {spec.noun}</button>
          <button type="button" className="btn" disabled={busy} onClick={close}>Cancel</button>
          {record && <button type="button" className="btn btn-danger ml-auto" disabled={busy} onClick={() => setAsking("delete")}>Delete</button>}
        </div>
      </form>
      {asking === "delete" && record && (
        <ConfirmDialog title={`Delete this ${spec.noun}?`} confirmLabel="Delete" busy={busy} onCancel={() => setAsking(null)} onConfirm={() => void run(async () => {
            await (spec.remove ?? ((id) => deleteRecord(spec.table, id)))(record.id);
            // The button that opened this is about to disappear with its record.
            requestAnimationFrame(() => document.getElementById("main")?.focus({ preventScroll: true }));
          })}>
          <p>{spec.deleteNote ? `${spec.deleteNote} ` : ""}This can&apos;t be undone.</p>
        </ConfirmDialog>
      )}
      {asking === "discard" && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" onCancel={() => setAsking(null)} onConfirm={onClose}>
          <p>What you typed here hasn&apos;t been saved.</p>
        </ConfirmDialog>
      )}
    </dialog>
  );
}

type Editing<T extends TableName> = { record?: Rec<T>; initial?: Partial<Rec<T>> } | null;

/** Holds which record is open. `form` goes anywhere in the page. */
export function useRecordForm<T extends TableName>(spec: FormSpec<T>) {
  const [editing, setEditing] = useState<Editing<T>>(null);
  return {
    add: (initial?: Partial<Rec<T>>) => setEditing({ initial }),
    edit: (record: Rec<T>) => setEditing({ record }),
    form: editing && <RecordForm spec={spec} {...editing} onClose={() => setEditing(null)} />,
  };
}

/** A list row that opens its record. */
export function RecordRow({ title, detail, onEdit, lead, children }: { title: string; detail?: React.ReactNode; onEdit: () => void; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="border-b border-line py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-4">
        {lead}
        <div className="min-w-0 flex-1">
          <p className="font-medium break-words">{title}</p>
          {detail && <div className="text-sm break-words text-muted">{detail}</div>}
        </div>
        <button className="btn min-h-11 shrink-0 px-3 text-sm" aria-label={`Edit ${title}`} onClick={onEdit}>Edit</button>
      </div>
      {children}
    </li>
  );
}
