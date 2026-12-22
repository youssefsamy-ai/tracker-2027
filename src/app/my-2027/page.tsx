import type { Metadata } from "next";
import { GlancePage } from "@/components/sections/glance";

export const metadata: Metadata = { title: "My 2027" };

export default function Page() {
  return <GlancePage />;
}
