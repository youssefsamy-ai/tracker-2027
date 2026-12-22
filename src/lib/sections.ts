import {
  Banknote, BookOpen, Brain, BriefcaseBusiness, CalendarDays, Dumbbell, FlaskConical, GraduationCap,
  House, MoonStar, Settings2, Sparkles, Trophy, type LucideIcon,
} from "lucide-react";

export type Section = {
  slug: string;
  label: string;
  icon: LucideIcon;
};

export const SECTIONS: Section[] = [
  { slug: "", label: "Overview", icon: House },
  { slug: "academics", label: "Academics", icon: GraduationCap },
  { slug: "skills", label: "Skills & Learning", icon: BookOpen },
  { slug: "opportunities", label: "Opportunities", icon: BriefcaseBusiness },
  { slug: "experience", label: "Experience Log", icon: Trophy },
  { slug: "research", label: "Research", icon: FlaskConical },
  { slug: "well-being", label: "Mental Well-being", icon: Brain },
  { slug: "fitness", label: "Fitness", icon: Dumbbell },
  { slug: "islamic-practice", label: "Islamic Practice", icon: MoonStar },
  { slug: "finance", label: "Finance", icon: Banknote },
  { slug: "self-care", label: "Self-care", icon: Sparkles },
  { slug: "calendar", label: "Calendar & Reports", icon: CalendarDays },
  { slug: "settings", label: "Settings & Data", icon: Settings2 },
];

export const hrefOf = (slug: string) => (slug ? `/${slug}/` : "/");
