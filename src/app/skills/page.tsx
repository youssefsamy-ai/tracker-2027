import type { Metadata } from "next";
import { SkillsPage } from "@/components/sections/learning";

export const metadata: Metadata = { title: "Skills & Learning" };

export default function Page() {
  return <SkillsPage />;
}
