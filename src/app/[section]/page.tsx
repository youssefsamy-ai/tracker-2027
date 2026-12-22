import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SECTIONS } from "@/lib/sections";

type Props = { params: Promise<{ section: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => SECTIONS.filter((s) => s.planned).map((s) => ({ section: s.slug }));

const find = async (params: Props["params"]) => {
  const { section } = await params;
  return SECTIONS.find((s) => s.slug === section && s.planned);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${(await find(params))?.label ?? "Not found"} | 2027 Personal Tracker` };
}

export default async function PlannedSection({ params }: Props) {
  const section = await find(params);
  if (!section?.planned) notFound();
  return (
    <div className="max-w-prose space-y-3">
      <h1>{section.label}</h1>
      <p className="text-lg">{section.planned.summary}</p>
      <p className="text-muted">This section isn&apos;t built yet. It&apos;s planned for phase {section.planned.phase}.</p>
    </div>
  );
}
