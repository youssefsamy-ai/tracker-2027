import type { Metadata } from "next";
import { FinancePage } from "@/components/sections/finance";

export const metadata: Metadata = { title: "Finance" };

export default function Page() {
  return <FinancePage />;
}
