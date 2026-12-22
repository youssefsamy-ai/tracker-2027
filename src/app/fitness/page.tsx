import type { Metadata } from "next";
import { FitnessPage } from "@/components/sections/fitness";

export const metadata: Metadata = { title: "Physical Health" };

export default function Page() {
  return <FitnessPage />;
}
