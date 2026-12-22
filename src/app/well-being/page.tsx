import type { Metadata } from "next";
import { WellBeingPage } from "@/components/sections/well-being";

export const metadata: Metadata = { title: "Mental Well-being | 2027 Personal Tracker" };

export default function Page() {
  return <WellBeingPage />;
}
