import type { Metadata } from "next";
import { ReviewsPage } from "@/components/sections/reviews";

export const metadata: Metadata = { title: "Reviews" };

export default function Page() {
  return <ReviewsPage />;
}
