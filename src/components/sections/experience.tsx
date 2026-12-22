"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { LinkList, linksField } from "@/components/items-editor";
import { RecordRow, useRecordForm, type FormSpec } from "@/components/record-form";
import { Card, CareerLink } from "@/components/ui";
import { formatDate, type DateStr } from "@/lib/dates";
import { useRows } from "@/lib/hooks";
import type { Rec } from "@/lib/schema";

type Application = Rec<"applications">;
type Experience = Rec<"experiences">;
type Opportunities = Rec<"opportunities">[];

const STATUS: Record<Experience["status"], string> = { upcoming: "Upcoming", inProgress: "In progress", completed: "Completed", withdrawn: "Withdrawn" };
const joined = (parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(", ");
const opportunityField = (opportunities: Opportunities) => ({
  key: "opportunityId", label: "Related opportunity", type: "select" as const, emptyLabel: "None", options: opportunities.map((o) => ({ value: o.id, label: o.name })),
});

const applicationSpec = (opportunities: Opportunities): FormSpec<"applications"> => ({
  table: "applications",
  noun: "application",
  fields: [
    { key: "organization", label: "Organization or program", type: "text", required: true },
    { key: "role", label: "Role", type: "text" },
    { key: "appliedDate", label: "Date applied", type: "date" },
    { key: "status", label: "Status or outcome", type: "text", suggestions: ["Applied", "Interview", "Accepted", "Rejected", "Waitlisted", "Withdrawn"] },
    opportunityField(opportunities),
    { key: "interviewStages", label: "Interview stages", type: "textarea" },
    { key: "notes", label: "Notes", type: "textarea" },
    { key: "archived", label: "Archived", type: "checkbox" },
  ],
});

const experienceSpec = (opportunities: Opportunities): FormSpec<"experiences"> => ({
  table: "experiences",
  noun: "experience",
  check: (d) => ({ endDate: d.startDate && d.endDate && String(d.endDate) < String(d.startDate) ? "This is before the start date" : undefined }),
  fields: [
    { key: "title", label: "Program, event or competition", type: "text", required: true },
    { key: "role", label: "Your role", type: "text" },
    { key: "organization", label: "Organization", type: "text" },
    { key: "startDate", label: "Start date", type: "date" },
    { key: "endDate", label: "End date", type: "date" },
    { key: "status", label: "Status", type: "select", options: Object.entries(STATUS).map(([value, label]) => ({ value, label })) },
    opportunityField(opportunities),
    { key: "resumeSummary", label: "Résumé summary", type: "textarea", hint: "In your own words, ready to copy." },
    { key: "description", label: "Description", type: "textarea", more: true },
    { key: "skills", label: "Skills gained", type: "textarea", more: true },
    { key: "outcomes", label: "Outcomes or awards", type: "textarea", more: true },
    { ...linksField("links", "Links"), more: true },
    { key: "reflection", label: "Reflection", type: "textarea", more: true },
    { key: "archived", label: "Archived", type: "checkbox", more: true },
  ],
});

type Entry = { id: string; date: DateStr | null; archived: boolean; text: string } & ({ kind: "application"; record: Application } | { kind: "experience"; record: Experience });

function CopyButton({ text, name }: { text: string; name: string }) {
  const [state, setState] = useState("Copy summary");
  return (
    <button className="btn mt-2 text-sm" aria-label={`${state}: ${name}`} onClick={() => navigator.clipboard.writeText(text).then(() => setState("Copied"), () => setState("Couldn't copy. Select the text instead"))}>
      <span aria-live="polite">{state}</span>
    </button>
  );
}

export function ExperiencePage() {
  const opportunities = useRows("opportunities");
  const applications = useRows("applications");
  const experiences = useRows("experiences");
  const [show, setShow] = useState<"all" | "application" | "experience" | "archived">("all");
  const [search, setSearch] = useState("");
  const application = useRecordForm(applicationSpec(opportunities));
  const experience = useRecordForm(experienceSpec(opportunities));
  const nameOf = (id: string | null) => opportunities.find((o) => o.id === id)?.name;

  const entries: Entry[] = [
    ...applications.map((r) => ({ id: r.id, kind: "application" as const, record: r, date: r.appliedDate, archived: r.archived, text: `${r.organization} ${r.role} ${r.status} ${r.notes}` })),
    ...experiences.map((r) => ({ id: r.id, kind: "experience" as const, record: r, date: r.startDate ?? r.endDate, archived: r.archived, text: `${r.title} ${r.organization} ${r.role} ${r.skills} ${r.outcomes} ${r.description} ${r.resumeSummary}` })),
  ];
  const words = search.trim().toLowerCase();
  const shown = entries
    .filter((e) => (show === "archived" ? e.archived : !e.archived && (show === "all" || e.kind === show)) && e.text.toLowerCase().includes(words))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const years = [...new Set(shown.map((e) => e.date?.slice(0, 4) ?? "No date"))];

  return (
    <div className="space-y-6">
      <CareerLink />
      <h1>Experience Log</h1>
      <p className="max-w-prose text-muted">What you&apos;ve applied to and taken part in. Opportunities you&apos;re still considering belong in Opportunities.</p>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => experience.add({ status: "upcoming" })}><Plus size={18} aria-hidden /> Add experience</button>
        <button className="btn" onClick={() => application.add()}><Plus size={18} aria-hidden /> Add application</button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <input type="search" className="field" aria-label="Search the log" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="field" aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
          <option value="all">Everything</option><option value="experience">Participation</option><option value="application">Applications</option><option value="archived">Archived</option>
        </select>
      </div>
      {years.map((year) => (
        <Card key={year} title={year}>
          <ol>
            {shown.filter((e) => (e.date?.slice(0, 4) ?? "No date") === year).map((e) => {
              if (e.kind === "application") {
                const r = e.record;
                return (
                  <RecordRow key={e.id} title={joined([r.role, r.organization])} onEdit={() => application.edit(r)}
                    detail={<><p>{joined(["Application", r.appliedDate && formatDate(r.appliedDate), r.status, nameOf(r.opportunityId) && `for ${nameOf(r.opportunityId)}`])}</p>{r.interviewStages && <p className="whitespace-pre-wrap">Interviews: {r.interviewStages}</p>}{r.notes && <p className="whitespace-pre-wrap">{r.notes}</p>}</>} />
                );
              }
              const r = e.record;
              const more = ([["Description", r.description], ["Skills gained", r.skills], ["Outcomes or awards", r.outcomes], ["Reflection", r.reflection]] as const).filter(([, v]) => v);
              return (
                <RecordRow key={e.id} title={r.title} onEdit={() => experience.edit(r)}
                  detail={<p>{joined([r.role, r.organization, r.startDate && (r.endDate ? `${formatDate(r.startDate)} to ${formatDate(r.endDate)}` : `from ${formatDate(r.startDate)}`), !r.startDate && r.endDate && `ended ${formatDate(r.endDate)}`, STATUS[r.status], nameOf(r.opportunityId) && `through ${nameOf(r.opportunityId)}`])}</p>}>
                  {r.resumeSummary && <div className="mt-2 rounded-lg bg-ground p-3"><p className="break-words whitespace-pre-wrap">{r.resumeSummary}</p><CopyButton text={r.resumeSummary} name={r.title} /></div>}
                  {(more.length > 0 || r.links.length > 0) && (
                    <details>
                      <summary className="min-h-11 content-center text-sm underline underline-offset-4">Details</summary>
                      <dl className="space-y-2 text-sm">{more.map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="break-words whitespace-pre-wrap">{value}</dd></div>)}</dl>
                      <LinkList links={r.links} />
                    </details>
                  )}
                </RecordRow>
              );
            })}
          </ol>
        </Card>
      ))}
      {!shown.length && <p className="text-muted">{entries.length ? "Nothing matches." : "Your timeline starts with the first record you add."}</p>}
      {application.form}{experience.form}
    </div>
  );
}
