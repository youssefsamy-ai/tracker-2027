import {
  Banknote, BookOpen, Brain, BriefcaseBusiness, CalendarDays, Compass, Dumbbell, FlaskConical, GraduationCap,
  MoonStar, NotebookPen, Settings2, Sparkles, Sprout, Sun, Target, Trophy, type LucideIcon,
} from "lucide-react";

export type Section = { slug: string; label: string; icon: LucideIcon };
export type NavItem = Section & { children?: Section[] };

/** Addresses are stored in bookmarks and installed apps, so labels may change but slugs don't. */
export const PLAN: NavItem[] = [
  { slug: "", label: "Home", icon: Compass },
  { slug: "my-2027", label: "My 2027", icon: Sprout },
  { slug: "today", label: "My day", icon: Sun },
  { slug: "goals", label: "Goals", icon: Target },
  { slug: "reviews", label: "Reviews", icon: NotebookPen },
  { slug: "calendar", label: "Calendar", icon: CalendarDays },
];

export const CAREER: Section[] = [
  { slug: "skills", label: "Skills & Learning", icon: BookOpen },
  { slug: "opportunities", label: "Opportunities", icon: BriefcaseBusiness },
  { slug: "experience", label: "Experience Log", icon: Trophy },
  { slug: "research", label: "Research", icon: FlaskConical },
];

export const LIFE: NavItem[] = [
  { slug: "academics", label: "Academics", icon: GraduationCap },
  { slug: "career", label: "Career & Research", icon: BriefcaseBusiness, children: CAREER },
  { slug: "islamic-practice", label: "Deen", icon: MoonStar },
  { slug: "fitness", label: "Physical Health", icon: Dumbbell },
  { slug: "well-being", label: "Mental Growth", icon: Brain },
  { slug: "self-care", label: "Personal Development", icon: Sparkles },
  { slug: "finance", label: "Finance", icon: Banknote },
];

export const SETTINGS: NavItem = { slug: "settings", label: "Settings & Data", icon: Settings2 };

export const hrefOf = (slug: string) => (slug ? `/${slug}/` : "/");
