import type { Metadata } from "next";
import { ResearchPage } from "@/components/sections/research";

export const metadata: Metadata = { title: "Research | 2027 Personal Tracker" };

export default function Page() {
  return <ResearchPage />;
}
