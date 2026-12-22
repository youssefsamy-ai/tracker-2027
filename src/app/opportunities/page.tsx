import type { Metadata } from "next";
import { OpportunitiesPage } from "@/components/sections/opportunities";

export const metadata: Metadata = { title: "Opportunities | 2027 Personal Tracker" };

export default function Page() {
  return <OpportunitiesPage />;
}
