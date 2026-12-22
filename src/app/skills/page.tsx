import type { Metadata } from "next";
import { SkillsPage } from "@/components/sections/learning";

export const metadata: Metadata = { title: "Skills & Learning | 2027 Personal Tracker" };

export default function Page() {
  return <SkillsPage />;
}
