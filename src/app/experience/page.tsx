import type { Metadata } from "next";
import { ExperiencePage } from "@/components/sections/experience";

export const metadata: Metadata = { title: "Experience Log" };

export default function Page() {
  return <ExperiencePage />;
}
