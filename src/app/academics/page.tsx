import type { Metadata } from "next";
import { AcademicsPage } from "@/components/sections/academics";

export const metadata: Metadata = { title: "Academics" };

export default function Page() {
  return <AcademicsPage />;
}
