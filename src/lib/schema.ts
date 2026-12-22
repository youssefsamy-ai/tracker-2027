import { z } from "zod";
import { daysBetween } from "./dates";

/**
 * The single definition of every stored record. Forms, database writes and backup
 * imports all validate against these schemas.
 *
 * Changing a shape? Bump SCHEMA_VERSION, add a Dexie version in db.ts and add the
 * matching step to `migrations` in backup.ts so older backups still import.
 */
export const SCHEMA_VERSION = 5;

/** Plain wording for any rule without its own message. */
z.config({
  customError: (issue) => {
    if (issue.code === "too_big") return issue.origin === "string" ? `Use ${issue.maximum} characters or fewer` : `Enter ${issue.maximum} or less`;
    if (issue.code === "too_small" && issue.origin !== "string") return issue.inclusive ? `Enter ${issue.minimum} or more` : `Enter more than ${issue.minimum}`;
    if (issue.code === "invalid_type" && issue.expected === "int") return "Enter a whole number";
    return undefined;
  },
});

const id = z.string().min(1).max(100);
const date = z.iso.date("Enter a valid date");
const optDate = date.nullable().default(null);
const text = z.string().max(20_000).default("");
const title = z.string().trim().min(1, "This field is required").max(300);
const amount = z.number().min(0, "Enter zero or more");
const optAmount = amount.nullable().default(null);
const flag = z.boolean().default(false);
/** null means "not recorded", which is never the same as "no". */
const habit = z.boolean().nullable().default(null);
const ref = id.nullable().default(null);
const percent = z.number().min(0).max(100).default(0);
const priority = z.enum(["low", "medium", "high"]).nullable().default(null);
// Only web links: blocks javascript: and similar URLs from imported files.
const webUrl = z.url({ protocol: /^https?$/, error: "Enter a link starting with http:// or https://" });
const url = z.union([z.literal(""), webUrl]).default("");
const links = z.array(z.strictObject({ label: z.string().max(300), url: webUrl })).default([]);

const base = { id, createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() };

export const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
const prayer = z
  .strictObject({ status: z.enum(["onTime", "late", "missed"]).nullable().default(null), note: text })
  .default({ status: null, note: "" });

/** The seven parts of life on the wheel. Ids are stored, so never rename one. */
export const AREA_IDS = ["academics", "career", "deen", "health", "mental", "personal", "finance"] as const;
export type AreaId = (typeof AREA_IDS)[number];
const area = z.enum(AREA_IDS);
const time = z.union([z.literal(""), z.iso.time({ precision: -1 })]).default("");

export const DEFAULT_SELF_CARE = [
  { id: "skincare", label: "Skincare routine", archived: false },
  { id: "hair-care", label: "Hair-care routine", archived: false },
  { id: "teeth-morning", label: "Brushed teeth (morning)", archived: false },
  { id: "teeth-night", label: "Brushed teeth (night)", archived: false },
];

/** Overview cards in their default order. Ids are stored, so never rename one. */
export const CARDS = {
  academics: "Academic priorities",
  opportunities: "Upcoming opportunities",
  research: "Research next steps",
  fitness: "This week's fitness",
  reading: "Reading",
  screen: "Screen time",
  dental: "Dental cleaning",
  month: "This month",
  year: "Year map",
  setup: "Setup and backup",
} as const;
export type CardId = keyof typeof CARDS;
export const DEFAULT_CARDS = Object.keys(CARDS).map((cardId) => ({ id: cardId, visible: true }));

/** Saved order first, then any cards added to the app since. */
export function orderedCards(saved: { id: string; visible: boolean }[]) {
  const known = saved.filter((c): c is { id: CardId; visible: boolean } => c.id in CARDS);
  const added = (Object.keys(CARDS) as CardId[]).filter((cardId) => !known.some((c) => c.id === cardId));
  return [...known, ...added.map((cardId) => ({ id: cardId, visible: true }))];
}

const positiveTarget = z.number("Enter a number").positive("Enter a number above zero");

export const settingsSchema = z
  .strictObject({
    id: z.literal("settings"),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    appName: z.string().trim().min(1, "Enter a name for the app").max(40).default("2027"),
    tagline: z.string().trim().max(60).default("My Year of Growth"),
    vision: z.string().trim().max(300).default("I'm building a disciplined, knowledgeable, healthy, and balanced life."),
    displayName: z.string().trim().max(60).default(""),
    year: z.number("Enter a year").int().min(2000, "Enter a year from 2000 to 2100").max(2100, "Enter a year from 2000 to 2100").default(2027),
    theme: z.enum(["system", "light", "dark"]).default("dark"),
    weekStart: z.number().int().min(0).max(6).default(1),
    screenTimeTarget: z.number().int("Enter whole minutes").min(0).max(1440, "A day has 1,440 minutes").nullable().default(null),
    gymWeeklyTarget: z.number().int("Enter a whole number").min(1).max(14).nullable().default(null),
    runWeeklyTarget: z.number("Enter a number").int("Enter a whole number").min(1).max(14).default(2),
    booksMonthlyTarget: z.number("Enter a number").int("Enter a whole number").min(1).max(31).default(2),
    quranDailyPages: positiveTarget.max(604, "Enter 604 pages or fewer").default(1),
    studyWeeklyHours: positiveTarget.max(168, "A week has 168 hours").nullable().default(null),
    learningWeeklyHours: positiveTarget.max(168, "A week has 168 hours").nullable().default(null),
    gpaTarget: positiveTarget.max(10).default(4),
    gradeScale: z
      .array(z.strictObject({
        letter: z.string().trim().min(1, "Every grade needs a letter").max(5),
        points: z.number("Every grade needs points").min(0).max(10),
      }))
      .refine((rows) => new Set(rows.map((r) => r.letter.toUpperCase())).size === rows.length, "Each letter can appear only once")
      .default([]),
    ramadanStart: optDate,
    ramadanEnd: optDate,
    creatineUnit: z.string().trim().min(1, "Enter a unit").max(20).default("g"),
    financeAppName: z.string().trim().max(100).default(""),
    dentalIntervalMonths: z.number("Enter a number").int("Enter a whole number").min(1).max(36).default(3),
    selfCareSteps: z
      .array(z.strictObject({ id, label: z.string().trim().min(1, "Every step needs a name").max(80), archived: z.boolean() }))
      .refine((steps) => new Set(steps.map((s) => s.id)).size === steps.length, "Each step must be unique")
      .default(DEFAULT_SELF_CARE),
    /** Entered by the user from official AUC sources. */
    academic: z
      .strictObject({
        officialGpa: z.number().min(0).max(10).nullable().default(null),
        officialCredits: z.number().min(0).max(1000).nullable().default(null),
        declarationReviewed: flag,
        declarationDeadline: optDate,
        declarationNotes: text,
      })
      .prefault({}),
    cards: z.array(z.strictObject({ id, visible: z.boolean() })).default(DEFAULT_CARDS),
  })
  .superRefine((s, ctx) => {
    const fail = (path: "ramadanStart" | "ramadanEnd", message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    const { ramadanStart: start, ramadanEnd: end } = s;
    if (start && !end) return fail("ramadanEnd", "Add the end date too, or clear the start date");
    if (end && !start) return fail("ramadanStart", "Add the start date too, or clear the end date");
    if (!start || !end) return;
    if (!start.startsWith(`${s.year}-`)) return fail("ramadanStart", `Choose a date in ${s.year}`);
    if (end < start) return fail("ramadanEnd", "The end date must be after the start date");
    if (daysBetween(start, end) > 29) fail("ramadanEnd", "Ramadan lasts at most 30 days. Check both dates");
  });

export const schemas = {
  settings: settingsSchema,

  /** One record per day. The id is the date, so a day can never have two records. */
  dailyLogs: z
    .strictObject({
      ...base,
      date,
      prayers: z
        .strictObject({ fajr: prayer, dhuhr: prayer, asr: prayer, maghrib: prayer, isha: prayer })
        .prefault({}),
      quranDone: habit,
      quranPages: optAmount,
      quranNote: text,
      taraweeh: habit,
      screenMinutes: amount.max(1440).nullable().default(null),
      socialMinutes: amount.max(1440).nullable().default(null),
      screenNote: text,
      creatine: habit,
      creatineAmount: optAmount,
      financeLogged: habit,
      financeNote: text,
      selfCare: z.record(id, z.boolean()).default({}),
      reflection: text,
      energy: z.number().int("Enter a whole number").min(1).max(10).nullable().default(null),
      sleepHours: amount.max(24, "A day has 24 hours").nullable().default(null),
      mood: z.enum(["great", "good", "okay", "low", "hard"]).nullable().default(null),
      journal: text,
    })
    .refine((log) => log.id === log.date, { path: ["id"], message: "A daily log id must match its date" }),

  courses: z.strictObject({
    ...base,
    name: title,
    code: text,
    term: text,
    instructor: text,
    /** The two courses that decide the Computer Science declaration. */
    requirement: z.enum(["CS1", "CS2"]).nullable().default(null),
    targetGrade: z.string().max(5).default("A"),
    currentGrade: text,
    finalGrade: text,
    credits: optAmount,
    /** The official GPA already covers this course, so estimates must not add it again. */
    inOfficialGpa: flag,
    components: z
      .array(z.strictObject({
        id,
        name: z.string().trim().min(1, "Every component needs a name").max(300),
        weight: z.number("Every component needs a weight").min(0, "Weights can't be negative").max(100, "A weight can't be over 100%"),
        /** points: total earned over total possible. equal: average of each percentage. */
        combine: z.enum(["points", "equal"]).default("points"),
      }))
      .default([]),
    links,
    notes: text,
    archived: flag,
  }),
  assessments: z.strictObject({
    ...base,
    courseId: id,
    componentId: ref,
    title,
    score: optAmount,
    maxScore: z.number().positive("Enter a number above zero").nullable().default(null),
    date: optDate,
    dueDate: optDate,
    notes: text,
  }),
  studyTasks: z.strictObject({
    ...base,
    courseId: ref,
    kind: z.enum(["task", "revision", "deadline", "exam"]).default("task"),
    title,
    date: optDate,
    minutes: optAmount,
    priority,
    status: z.enum(["todo", "inProgress", "done"]).default("todo"),
    notes: text,
  }),

  /** Covers both skills courses and the trading/investing learning tracker. */
  learningItems: z.strictObject({
    ...base,
    track: z.enum(["skills", "finance"]).default("skills"),
    title,
    provider: text,
    topic: text,
    url,
    startDate: optDate,
    targetDate: optDate,
    completedDate: optDate,
    status: z.enum(["interested", "planned", "inProgress", "completed", "paused", "dropped"]).default("interested"),
    progress: percent,
    estimatedHours: optAmount,
    certificate: flag,
    keySkills: text,
    project: text,
    practice: text,
    opportunityId: ref,
    priority,
    notes: text,
    archived: flag,
  }),
  /** Actual hours are the sum of these sessions, so they are never typed twice. */
  learningSessions: z.strictObject({ ...base, learningItemId: id, date, minutes: amount, notes: text }),

  opportunities: z.strictObject({
    ...base,
    name: title,
    organization: text,
    type: z
      .enum(["fellowship", "internship", "competition", "scholarship", "research", "training", "conference", "exchange", "other"])
      .default("other"),
    description: text,
    url,
    location: text,
    format: z.enum(["online", "inPerson", "hybrid"]).nullable().default(null),
    openingDate: optDate,
    deadlineKind: z.enum(["date", "rolling", "unknown"]).default("unknown"),
    deadline: optDate,
    deadlineTimeZone: text,
    eligibility: text,
    requirements: text,
    benefits: text,
    priority,
    status: z
      .enum(["notApplied", "preparing", "applied", "interview", "accepted", "rejected", "waitlisted", "withdrawn", "closed"])
      .default("notApplied"),
    appliedDate: optDate,
    interviewDates: z.array(date).default([]),
    nextSteps: text,
    contact: text,
    followUpDate: optDate,
    documents: links,
    notes: text,
    archived: flag,
  }),
  applications: z.strictObject({
    ...base,
    opportunityId: ref,
    organization: title,
    role: text,
    appliedDate: optDate,
    status: text,
    interviewStages: text,
    notes: text,
    archived: flag,
  }),
  experiences: z.strictObject({
    ...base,
    opportunityId: ref,
    title,
    role: text,
    organization: text,
    startDate: optDate,
    endDate: optDate,
    status: z.enum(["upcoming", "inProgress", "completed", "withdrawn"]).default("upcoming"),
    description: text,
    skills: text,
    outcomes: text,
    links,
    reflection: text,
    resumeSummary: text,
    archived: flag,
  }),

  researchProjects: z.strictObject({
    ...base,
    title,
    topic: text,
    professor: text,
    department: text,
    contact: text,
    question: text,
    papers: z.array(z.strictObject({ id, title: z.string().trim().min(1, "Every paper needs a title").max(300), authors: text, link: text, notes: text })).default([]),
    literatureStatus: text,
    experimentNotes: text,
    links,
    nextAction: text,
    nextActionDate: optDate,
    status: z
      .enum(["exploring", "preparing", "contacted", "discussing", "active", "paused", "completed", "notProceeding"])
      .default("exploring"),
    notes: text,
    archived: flag,
  }),
  researchMeetings: z.strictObject({ ...base, projectId: id, date, discussion: text, decisions: text, actionItems: text }),
  researchTasks: z.strictObject({
    ...base,
    projectId: id,
    title,
    kind: z.enum(["task", "milestone", "deliverable"]).default("task"),
    dueDate: optDate,
    done: flag,
    notes: text,
  }),

  books: z.strictObject({
    ...base,
    title,
    author: text,
    genre: text,
    startDate: optDate,
    completedDate: optDate,
    status: z.enum(["wantToRead", "reading", "completed", "paused", "dropped"]).default("wantToRead"),
    totalPages: z.number().int().positive().nullable().default(null),
    currentPage: z.number().int().min(0).default(0),
    rating: z.number().int().min(1).max(5).nullable().default(null),
    notes: text,
    archived: flag,
  }),
  readingLogs: z.strictObject({ ...base, bookId: ref, date, pages: optAmount, minutes: optAmount, notes: text }),

  gymSessions: z.strictObject({
    ...base,
    date,
    completed: flag,
    workout: text,
    minutes: optAmount,
    exercises: z
      .array(z.strictObject({ id, name: title, sets: optAmount, reps: optAmount, weight: optAmount }))
      .default([]),
    notes: text,
  }),
  runs: z.strictObject({
    ...base,
    date,
    completed: flag,
    distanceKm: optAmount,
    minutes: optAmount,
    route: text,
    notes: text,
  }),

  dentalAppointments: z.strictObject({ ...base, date, completed: flag, provider: text, notes: text }),
  calendarEvents: z.strictObject({
    ...base,
    title,
    date,
    endDate: optDate,
    time,
    notes: text,
  }),

  goals: z.strictObject({
    ...base,
    title,
    area,
    description: text,
    milestones: z
      .array(z.strictObject({ id, title: z.string().trim().min(1, "Every step needs a name").max(300), done: flag, doneDate: optDate }))
      .default([]),
    /** Set only when the user says the whole goal is complete. */
    completedDate: optDate,
    archived: flag,
  }),
  /** The user's own plan for a day. Study, research and training items stay in their sections. */
  plannerTasks: z.strictObject({
    ...base,
    title,
    date,
    part: z.enum(["morning", "afternoon", "evening"]).default("morning"),
    time,
    priority,
    goalId: ref,
    /** Used when there is no goal to take it from. */
    area: area.nullable().default(null),
    done: flag,
    doneDate: optDate,
    notes: text,
  }),
  /** One per week or month, named by its first day. */
  reviews: z
    .strictObject({
      ...base,
      kind: z.enum(["week", "month"]),
      start: date,
      achievements: text,
      struggles: text,
      learned: text,
      improve: text,
      priorities: z.array(z.string().max(300)).max(3).default([]),
      journal: text,
    })
    .refine((r) => r.id === `${r.kind}-${r.start}`, { path: ["id"], message: "A review id must match its period" }),
  /** Favourites and lines the user wrote. The built-in ones live in affirmations.ts. */
  affirmations: z.strictObject({ ...base, text: title }),
} as const;

export type TableName = keyof typeof schemas;
export const TABLES = Object.keys(schemas) as TableName[];
export type Rec<T extends TableName> = z.infer<(typeof schemas)[T]>;
export type Settings = Rec<"settings">;

export const TABLE_LABELS: Record<TableName, string> = {
  settings: "Settings",
  dailyLogs: "Daily logs",
  courses: "Courses",
  assessments: "Assessments",
  studyTasks: "Study tasks",
  learningItems: "Learning items",
  learningSessions: "Learning sessions",
  opportunities: "Opportunities",
  applications: "Applications",
  experiences: "Experiences",
  researchProjects: "Research projects",
  researchMeetings: "Research meetings",
  researchTasks: "Research tasks",
  books: "Books",
  readingLogs: "Reading logs",
  gymSessions: "Gym sessions",
  runs: "Runs",
  dentalAppointments: "Dental appointments",
  calendarEvents: "Calendar events",
  goals: "Goals",
  plannerTasks: "Planner tasks",
  reviews: "Reviews",
  affirmations: "Affirmations",
};
