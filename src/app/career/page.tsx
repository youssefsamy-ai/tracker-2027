import type { Metadata } from "next";
import { CareerPage } from "@/components/sections/career";

export const metadata: Metadata = { title: "Career & Research" };

export default function Page() {
  return <CareerPage />;
}
