import type { Metadata } from "next";
import { WellBeingPage } from "@/components/sections/well-being";

export const metadata: Metadata = { title: "Mental Growth" };

export default function Page() {
  return <WellBeingPage />;
}
