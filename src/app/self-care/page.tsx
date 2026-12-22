import type { Metadata } from "next";
import { SelfCarePage } from "@/components/sections/self-care";

export const metadata: Metadata = { title: "Personal Development" };

export default function Page() {
  return <SelfCarePage />;
}
