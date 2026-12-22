import {
  Banknote, BookOpen, Brain, BriefcaseBusiness, CalendarDays, Dumbbell, FlaskConical, GraduationCap,
  House, MoonStar, Settings2, Sparkles, Trophy, type LucideIcon,
} from "lucide-react";

export type Section = {
  slug: string;
  label: string;
  icon: LucideIcon;
  /** Present until the section is built. */
  planned?: { phase: 3 | 4; summary: string };
};

export const SECTIONS: Section[] = [
  { slug: "", label: "Overview", icon: House },
  { slug: "academics", label: "Academics", icon: GraduationCap, planned: { phase: 3, summary: "CS1 and CS2 goals, grade components, GPA estimates and study planning." } },
  { slug: "skills", label: "Skills & Learning", icon: BookOpen, planned: { phase: 3, summary: "Software engineering and AI courses, learning hours and certificates." } },
  { slug: "opportunities", label: "Opportunities", icon: BriefcaseBusiness, planned: { phase: 3, summary: "Fellowships, internships and competitions, with deadlines and application status." } },
  { slug: "experience", label: "Experience Log", icon: Trophy, planned: { phase: 3, summary: "Applications and participation on a timeline, with résumé-ready summaries." } },
  { slug: "research", label: "Research", icon: FlaskConical, planned: { phase: 3, summary: "Topics, papers, meetings, tasks and your next action." } },
  { slug: "well-being", label: "Mental Well-being", icon: Brain },
  { slug: "fitness", label: "Fitness", icon: Dumbbell },
  { slug: "islamic-practice", label: "Islamic Practice", icon: MoonStar },
  { slug: "finance", label: "Finance", icon: Banknote },
  { slug: "self-care", label: "Self-care", icon: Sparkles },
  { slug: "calendar", label: "Calendar & Reports", icon: CalendarDays, planned: { phase: 4, summary: "Day, week and month views, with weekly, monthly and annual reviews." } },
  { slug: "settings", label: "Settings & Data", icon: Settings2 },
];

export const hrefOf = (slug: string) => (slug ? `/${slug}/` : "/");
