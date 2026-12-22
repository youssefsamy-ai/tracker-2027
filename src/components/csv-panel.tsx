"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { toCsv, type CsvTable } from "@/lib/csv";
import { localDate } from "@/lib/dates";
import { saveFile } from "@/lib/download";
import { useAllRows } from "@/lib/hooks";
import { TABLE_LABELS, TABLES } from "@/lib/schema";
import { Card } from "./ui";

export function CsvPanel() {
  const data = useAllRows();
  const [table, setTable] = useState<CsvTable>("opportunities");
  const [message, setMessage] = useState("");
  const tables = TABLES.filter((t): t is CsvTable => t !== "settings");
  const rows = data?.[table].length ?? 0;
  return (
    <Card title="Export to a spreadsheet" id="csv">
      <p className="max-w-prose">Download one kind of record as a CSV file for Excel or Google Sheets. It can&apos;t be imported back, so use a backup for safekeeping.</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <select className="field w-auto!" aria-label="Records to export" value={table} onChange={(e) => { setTable(e.target.value as CsvTable); setMessage(""); }}>
          {tables.map((t) => <option key={t} value={t}>{TABLE_LABELS[t]} ({data?.[t].length ?? 0})</option>)}
        </select>
        <button className="btn" disabled={!data || !rows} onClick={() => {
          saveFile(`tracker-2027-${TABLE_LABELS[table].toLowerCase().replaceAll(" ", "-")}-${localDate()}.csv`, toCsv(table, data!), "text/csv;charset=utf-8");
          setMessage("CSV exported. Check your downloads folder.");
        }}>
          <Download size={18} aria-hidden /> Export CSV
        </button>
      </div>
      <p role="status" className="mt-3 text-sm text-muted">{message || (data && !rows ? "There are no records of this kind yet." : "")}</p>
    </Card>
  );
}
