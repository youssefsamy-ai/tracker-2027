import type { Metadata } from "next";
import { DayPage } from "@/components/sections/day";

export const metadata: Metadata = { title: "My day" };

export default function Page() {
  return <DayPage />;
}
