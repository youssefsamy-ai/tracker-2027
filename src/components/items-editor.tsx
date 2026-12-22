"use client";

import { Plus, Trash2 } from "lucide-react";

type Item = Record<string, unknown>;

export type Column = {
  key: string;
  label: string;
  type?: "text" | "number" | "url" | "date";
  options?: readonly { value: string; label: string }[];
  /** Takes the whole row. */
  wide?: boolean;
};

/** Edits a short list kept inside a record, such as links or grade components. */
export function ItemsEditor({ noun, columns, blank, value, onChange, footer }: {
  noun: string; columns: Column[]; blank: () => Item; value: unknown; onChange: (value: unknown) => void;
  footer?: (items: Item[]) => React.ReactNode;
}) {
  const items = (value as Item[] | undefined) ?? [];
  const change = (i: number, key: string, next: unknown) => onChange(items.map((item, j) => (j === i ? { ...item, [key]: next } : item)));
  return (
    <div className="space-y-3">
      {items.map((item, i) => (
        <div key={(item.id as string | undefined) ?? i} className="flex items-start gap-2 border-b border-line pb-3">
          <div className="grid min-w-0 flex-1 grid-cols-6 gap-2">
            {columns.map((column) => {
              const props = { className: "field", "aria-label": `${noun[0]!.toUpperCase()}${noun.slice(1)} ${i + 1}: ${column.label}` };
              return (
                <div key={column.key} className={column.wide ? "col-span-6" : columns.filter((c) => !c.wide).length === 3 ? "col-span-2" : "col-span-3"}>
                  {column.options ? (
                    <select {...props} value={String(item[column.key] ?? "")} onChange={(e) => change(i, column.key, e.target.value)}>
                      {column.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : column.type === "number" ? (
                    <input {...props} type="number" min={0} step="any" inputMode="decimal" placeholder={column.label} value={(item[column.key] as number | null) ?? ""}
                      onChange={(e) => change(i, column.key, e.target.value === "" ? null : e.target.valueAsNumber)} />
                  ) : (
                    <input {...props} type={column.type ?? "text"} placeholder={column.label} value={String(item[column.key] ?? "")} onChange={(e) => change(i, column.key, e.target.value)} />
                  )}
                </div>
              );
            })}
          </div>
          <button type="button" className="btn shrink-0 px-3" aria-label={`Remove ${noun} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={18} aria-hidden /></button>
        </div>
      ))}
      {footer?.(items)}
      <button type="button" className="btn" onClick={() => onChange([...items, blank()])}><Plus size={18} aria-hidden /> Add {noun}</button>
    </div>
  );
}

export const linksField = (key: string, label: string) => ({
  key, label, type: "custom" as const,
  render: (value: unknown, onChange: (value: unknown) => void) => (
    <ItemsEditor noun="link" value={value} onChange={onChange} blank={() => ({ label: "", url: "" })}
      columns={[{ key: "label", label: "Name" }, { key: "url", label: "https://…", type: "url" }]} />
  ),
});

/** Opens separately and tells the other site nothing about this one. */
export function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="break-words text-ink underline underline-offset-4">{children}</a>;
}

export function LinkList({ links }: { links: { label: string; url: string }[] }) {
  if (!links.length) return null;
  return <ul className="flex flex-wrap gap-x-5 gap-y-1">{links.map((l, i) => <li key={i} className="min-h-8 content-center"><ExternalLink href={l.url}>{l.label || l.url}</ExternalLink></li>)}</ul>;
}
