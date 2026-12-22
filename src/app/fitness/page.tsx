import type { Metadata } from "next";
import { FitnessPage } from "@/components/sections/fitness";

export const metadata: Metadata = { title: "Fitness | 2027 Personal Tracker" };

export default function Page() {
  return <FitnessPage />;
}
