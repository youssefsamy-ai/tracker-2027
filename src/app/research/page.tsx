import type { Metadata } from "next";
import { ResearchPage } from "@/components/sections/research";

export const metadata: Metadata = { title: "Research" };

export default function Page() {
  return <ResearchPage />;
}
