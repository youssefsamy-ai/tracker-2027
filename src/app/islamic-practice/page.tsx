import type { Metadata } from "next";
import { WorshipPage } from "@/components/sections/worship";

export const metadata: Metadata = { title: "Deen" };

export default function Page() {
  return <WorshipPage />;
}
