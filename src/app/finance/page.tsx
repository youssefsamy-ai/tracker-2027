import type { Metadata } from "next";
import { FinancePage } from "@/components/sections/finance";

export const metadata: Metadata = { title: "Finance | 2027 Personal Tracker" };

export default function Page() {
  return <FinancePage />;
}
