"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { saveSettings } from "@/lib/db";
import { useSettings } from "@/lib/hooks";
import { CARDS, orderedCards, settingsSchema, type Settings } from "@/lib/schema";

/** While typing, any field may be empty. The schema decides what can be saved. */
type Draft = { [K in keyof Settings]: Settings[K] | null };
type Errors = Partial<Record<string, string>>;

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-line pt-6">
      <legend className="float-left mb-1 w-full font-serif text-2xl">{title}</legend>
      <div className="clear-both space-y-4">
        {note && <p className="max-w-prose text-muted">{note}</p>}
        {children}
      </div>
    </fieldset>
  );
}

export function SettingsPanel() {
  const settings = useSettings();
  const [status, setStatus] = useState("");
  if (!settings) return <p className="text-muted">Loading settings…</p>;
  return (
    <>
      <SettingsForm key={settings.updatedAt} initial={settings} onStatus={setStatus} />
      <p role="status" className="sr-only">{status}</p>
    </>
  );
}

function SettingsForm({ initial, onStatus }: { initial: Settings; onStatus: (text: string) => void }) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  // Overview links here with a field name, e.g. #ramadanStart.
  useEffect(() => {
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target && form.current?.contains(target)) {
      target.scrollIntoView({ block: "center" });
      target.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof Settings>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFailure("");
    const result = settingsSchema.safeParse(draft);
    if (!result.success) {
      const next: Errors = {};
      for (const issue of result.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      onStatus("");
      setFailure("Some settings need attention. Nothing was saved.");
      document.getElementById(Object.keys(next)[0] ?? "")?.focus();
      return;
    }
    try {
      await saveSettings(result.data);
      history.replaceState(null, "", location.pathname);
      onStatus("Settings saved");
    } catch (error) {
      setFailure(`Your settings weren't saved. ${error instanceof Error ? error.message : ""}`);
    }
  }

  const describe = (key: string, hint?: string) => ({
    id: key,
    "aria-invalid": Boolean(errors[key]),
    "aria-describedby": [hint && `${key}-hint`, errors[key] && `${key}-error`].filter(Boolean).join(" ") || undefined,
  });
  const error = (key: string) => errors[key] && <p id={`${key}-error`} className="text-sm text-danger">{errors[key]}</p>;

  const field = (key: keyof Settings, label: string, input: React.ReactNode, hint?: string) => (
    <div key={key} className="space-y-1">
      <label htmlFor={key} className="block font-medium">{label}</label>
      {input}
      {hint && <p id={`${key}-hint`} className="text-sm text-muted">{hint}</p>}
      {error(key)}
    </div>
  );
  const textField = (key: "appName" | "tagline" | "vision" | "displayName" | "creatineUnit" | "financeAppName", label: string, hint?: string) =>
    field(key, label, <input className="field" value={draft[key] ?? ""} onChange={(e) => set(key, e.target.value)} {...describe(key, hint)} />, hint);
  const numberField = (
    key: "year" | "screenTimeTarget" | "gymWeeklyTarget" | "runWeeklyTarget" | "booksMonthlyTarget" | "quranDailyPages" | "studyWeeklyHours" | "learningWeeklyHours" | "gpaTarget" | "dentalIntervalMonths",
    label: string,
    hint?: string,
  ) =>
    field(key, label, (
      <input
        className="field" type="number" step="any" inputMode="decimal"
        value={draft[key] ?? ""}
        onChange={(e) => set(key, e.target.value === "" ? null : e.target.valueAsNumber)}
        {...describe(key, hint)}
      />
    ), hint);
  const dateField = (key: "ramadanStart" | "ramadanEnd", label: string) =>
    field(key, label, <input className="field" type="date" value={draft[key] ?? ""} onChange={(e) => set(key, e.target.value || null)} {...describe(key)} />);

  const scale = draft.gradeScale ?? [];
  const steps = draft.selfCareSteps ?? [];
  const cards = orderedCards(draft.cards ?? []);
  const moveCard = (from: number, to: number) => {
    const next = [...cards];
    next.splice(to, 0, ...next.splice(from, 1));
    set("cards", next);
  };
  const grid = "grid gap-4 sm:grid-cols-2";

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-8">
      <Group title="Display">
        <div className={grid}>
          {textField("displayName", "Your name", "Used only in the greeting.")}
          {textField("appName", "App name")}
          {textField("tagline", "Line under the name", "Shown in the centre of the wheel.")}
          {field("theme", "Theme", (
            <select className="field" value={draft.theme ?? "system"} onChange={(e) => set("theme", e.target.value as Settings["theme"])} {...describe("theme")}>
              <option value="system">Match my device</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          ))}
          {field("weekStart", "Week starts on", (
            <select className="field" value={draft.weekStart ?? 1} onChange={(e) => set("weekStart", Number(e.target.value))} {...describe("weekStart")}>
              {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day, i) => <option key={day} value={i}>{day}</option>)}
            </select>
          ))}
          {numberField("year", "Tracker year", "Views and summaries cover this year only.")}
        </div>
        {textField("vision", "My vision for the year", "Opens your yearly page.")}
      </Group>

      <Group title="What's next" note="Choose which cards appear under What's next on your yearly page, and in what order.">
        <ul>
          {cards.map((card, i) => (
            <li key={card.id} className="flex items-center gap-2 border-b border-line py-1 last:border-b-0">
              <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-5 accent-accent" checked={card.visible} onChange={(e) => set("cards", cards.map((c, j) => (j === i ? { ...c, visible: e.target.checked } : c)))} />
                {CARDS[card.id]}
              </label>
              <button type="button" className="btn px-3" aria-label={`Move ${CARDS[card.id]} up`} disabled={i === 0} onClick={() => moveCard(i, i - 1)}><ArrowUp size={18} aria-hidden /></button>
              <button type="button" className="btn px-3" aria-label={`Move ${CARDS[card.id]} down`} disabled={i === cards.length - 1} onClick={() => moveCard(i, i + 1)}><ArrowDown size={18} aria-hidden /></button>
            </li>
          ))}
        </ul>
      </Group>

      <Group title="Targets" note="Leave a target empty if you haven't decided. Empty targets never count against you.">
        <div className={grid}>
          <div>
            {numberField("screenTimeTarget", "Phone screen time, minutes per day")}
            {draft.screenTimeTarget === null && (
              <button type="button" className="mt-1 min-h-11 text-left text-sm underline underline-offset-4" onClick={() => set("screenTimeTarget", 60)}>
                Use 60 minutes as a starting suggestion
              </button>
            )}
          </div>
          {numberField("gymWeeklyTarget", "Gym sessions per week")}
          {numberField("runWeeklyTarget", "Runs per week")}
          {numberField("booksMonthlyTarget", "Books per month")}
          {numberField("quranDailyPages", "Quran pages per day")}
          {numberField("studyWeeklyHours", "Study hours per week")}
          {numberField("learningWeeklyHours", "Skills learning hours per week")}
          {numberField("gpaTarget", "Target cumulative GPA")}
        </div>
      </Group>

      <Group title="Ramadan" note="Enter the dates once they're confirmed locally. Ramadan tracking appears only between them.">
        <div className={grid}>
          {dateField("ramadanStart", "First day")}
          {dateField("ramadanEnd", "Last day")}
        </div>
      </Group>

      <Group title="Grade points" note="Copy the letter grades and points from AUC's official catalog. GPA estimates stay off until you do.">
        <div id="gradeScale" tabIndex={-1} className="space-y-2">
          {scale.map((row, i) => (
            <div key={i} className="flex gap-2">
              <input className="field" aria-label={`Grade ${i + 1} letter`} placeholder="Letter" value={row.letter}
                onChange={(e) => set("gradeScale", scale.map((r, j) => (j === i ? { ...r, letter: e.target.value } : r)))} />
              <input className="field" type="number" step="any" inputMode="decimal" aria-label={`Grade ${i + 1} points`} placeholder="Points" value={row.points ?? ""}
                onChange={(e) => set("gradeScale", scale.map((r, j) => (j === i ? { ...r, points: (e.target.value === "" ? null : e.target.valueAsNumber) as number } : r)))} />
              <button type="button" className="btn px-3" aria-label={`Remove grade ${row.letter || i + 1}`} onClick={() => set("gradeScale", scale.filter((_, j) => j !== i))}>
                <Trash2 size={18} aria-hidden />
              </button>
            </div>
          ))}
          {error("gradeScale")}
          <button type="button" className="btn" onClick={() => set("gradeScale", [...scale, { letter: "", points: null as unknown as number }])}>
            <Plus size={18} aria-hidden /> Add grade
          </button>
        </div>
      </Group>

      <Group title="Self-care" note="Hiding a step keeps its history.">
        <div id="selfCareSteps" tabIndex={-1} className="space-y-2">
          {steps.map((step, i) => {
            const change = (patch: Partial<typeof step>) => set("selfCareSteps", steps.map((s, j) => (j === i ? { ...s, ...patch } : s)));
            return (
              <div key={step.id} className="flex items-center gap-2">
                <input className="field" aria-label={`Step ${i + 1} name`} value={step.label} onChange={(e) => change({ label: e.target.value })} />
                <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 px-2">
                  <input type="checkbox" className="size-5 accent-accent" checked={!step.archived} onChange={(e) => change({ archived: !e.target.checked })} aria-label={`Show ${step.label || `step ${i + 1}`} in daily routine`} />
                  Show
                </label>
              </div>
            );
          })}
          {error("selfCareSteps")}
          <button type="button" className="btn" onClick={() => set("selfCareSteps", [...steps, { id: crypto.randomUUID(), label: "", archived: false }])}>
            <Plus size={18} aria-hidden /> Add step
          </button>
        </div>
        <div className={grid}>{numberField("dentalIntervalMonths", "Months between dental cleanings")}</div>
      </Group>

      <Group title="Other details">
        <div className={grid}>
          {textField("creatineUnit", "Creatine unit")}
          {textField("financeAppName", "Finance app name", "Optional. Never enter passwords or account numbers.")}
        </div>
      </Group>

      <div className="sticky bottom-14 z-[5] -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-ground px-4 py-3 lg:bottom-0 lg:mx-0 lg:px-0">
        <button className="btn btn-primary" disabled={!dirty}>Save settings</button>
        {dirty && <button type="button" className="btn" onClick={() => { setDraft(initial); setErrors({}); setFailure(""); }}>Discard changes</button>}
        <p role={failure ? "alert" : undefined} className={failure ? "text-danger" : "text-muted"}>{failure || (dirty ? "Unsaved changes" : "All changes saved")}</p>
      </div>
    </form>
  );
}
