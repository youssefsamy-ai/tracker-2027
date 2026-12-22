import type { Metadata } from "next";
import { CalendarPage } from "@/components/sections/calendar";

export const metadata: Metadata = { title: "Calendar & Reports | 2027 Personal Tracker" };

export default function Page() {
  return <CalendarPage />;
}
