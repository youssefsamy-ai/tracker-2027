import type { AreaId } from "./schema";

export type Area = {
  label: string;
  /** Two lines on the wheel. */
  short: [string, string?];
  /** The page that owns this area. */
  slug: string;
  /** For marks and charts. Text never uses it. */
  color: string;
};

export const AREAS: Record<AreaId, Area> = {
  academics: { label: "Academics", short: ["Academics"], slug: "academics", color: "var(--area-academics)" },
  career: { label: "Career & Research", short: ["Career &", "Research"], slug: "career", color: "var(--area-career)" },
  deen: { label: "Deen", short: ["Deen"], slug: "islamic-practice", color: "var(--area-deen)" },
  health: { label: "Physical Health", short: ["Physical", "Health"], slug: "fitness", color: "var(--area-health)" },
  mental: { label: "Mental Growth", short: ["Mental", "Growth"], slug: "well-being", color: "var(--area-mental)" },
  personal: { label: "Personal Development", short: ["Personal", "Development"], slug: "self-care", color: "var(--area-personal)" },
  finance: { label: "Finance", short: ["Finance"], slug: "finance", color: "var(--area-finance)" },
};

export const AREA_OPTIONS = Object.entries(AREAS).map(([value, { label }]) => ({ value, label }));
