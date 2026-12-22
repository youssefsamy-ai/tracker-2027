"use client";

import Link from "next/link";
import { AreaHead, PageLoading } from "@/components/ui";
import { formatDate, relativeDay } from "@/lib/dates";
import { useDay, useRows } from "@/lib/hooks";
import { deadlineText, upcomingDeadlines } from "@/lib/opportunities";
import { CAREER, hrefOf } from "@/lib/sections";

/** Four rooms behind one petal, each showing where things stand. */
export function CareerPage() {
  const day = useDay();
  const items = useRows("learningItems").filter((i) => i.track === "skills" && !i.archived);
  const opportunities = useRows("opportunities");
  const experiences = useRows("experiences").filter((e) => !e.archived);
  const applications = useRows("applications").filter((a) => !a.archived);
  const projects = useRows("researchProjects").filter((p) => !p.archived && p.status !== "completed" && p.status !== "notProceeding");
  if (!day) return <PageLoading />;
  const { today } = day;
  const live = opportunities.filter((o) => !o.archived);
  const next = upcomingDeadlines(opportunities, today)[0];
  const action = projects.filter((p) => p.nextAction).sort((a, b) => (a.nextActionDate ?? "9999").localeCompare(b.nextActionDate ?? "9999"))[0];
  const latest = [...experiences].sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""))[0];
  const active = items.filter((i) => i.status === "inProgress");
  const cards: Record<string, { about: string; figures: [number, string][]; line: string }> = {
    skills: {
      about: "Software Engineering and AI courses, and the hours I give them.",
      figures: [[active.length, "in progress"], [items.filter((i) => i.status === "completed").length, "completed"]],
      line: active[0]?.title ?? "Nothing in progress. Add a course when you choose one.",
    },
    opportunities: {
      about: "Fellowships, competitions, internships and programs.",
      figures: [[live.length, "tracked"], [live.filter((o) => o.appliedDate).length, "applied"]],
      line: next ? `Next deadline: ${next.name}, ${deadlineText(next, today).toLowerCase()}` : "No upcoming deadlines.",
    },
    experience: {
      about: "What I've applied to and taken part in.",
      figures: [[experiences.length, "experiences"], [applications.length, "applications"]],
      line: latest ? `Latest: ${latest.title}${latest.startDate ? `, ${formatDate(latest.startDate, { month: "long", year: "numeric" })}` : ""}` : "Starts with the first thing you record.",
    },
    research: {
      about: "Finding a question, and a professor to explore it with.",
      figures: [[projects.length, "open projects"]],
      line: action ? `Next: ${action.nextAction}${action.nextActionDate ? `, ${relativeDay(today, action.nextActionDate)}` : ""}` : "No next step set.",
    },
  };
  return (
    <div className="space-y-6">
      <AreaHead area="career">Skills to build, doors to try, and research to begin.</AreaHead>
      <ul className="grid gap-6 sm:grid-cols-2">
        {CAREER.map(({ slug, label, icon: Icon }) => {
          const { about, figures, line } = cards[slug]!;
          return (
            <li key={slug}>
              <Link href={hrefOf(slug)} className="card flex h-full flex-col p-5 transition-colors hover:border-accent sm:p-6">
                <h2 className="flex items-center gap-3"><Icon size={22} aria-hidden className="text-accent" />{label}</h2>
                <p className="mt-1 text-muted">{about}</p>
                <p className="my-5 flex flex-wrap gap-x-8 gap-y-2">{figures.map(([n, what]) => <span key={what}><span className="figure">{n}</span> <span className="text-sm text-muted">{what}</span></span>)}</p>
                <p className="mt-auto border-t border-line pt-3 break-words">{line}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
