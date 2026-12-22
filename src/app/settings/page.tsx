import type { Metadata } from "next";
import { CsvPanel } from "@/components/csv-panel";
import { DataPanel } from "@/components/data-panel";
import { SettingsPanel } from "@/components/settings-panel";

export const metadata: Metadata = { title: "Settings & Data" };

export default function Page() {
  return (
    <div className="max-w-3xl space-y-10">
      <h1>Settings &amp; Data</h1>
      <DataPanel />
      <CsvPanel />
      <SettingsPanel />
    </div>
  );
}
