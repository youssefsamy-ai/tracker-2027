import type { Metadata } from "next";
import { SelfCarePage } from "@/components/sections/self-care";

export const metadata: Metadata = { title: "Self-care | 2027 Personal Tracker" };

export default function Page() {
  return <SelfCarePage />;
}
