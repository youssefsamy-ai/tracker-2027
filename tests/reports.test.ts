import { beforeEach, describe, expect, it } from "vitest";
import { createBackup, deleteAllData, type BackupData } from "@/lib/backup";
import { calendarEntries, entriesOn } from "@/lib/calendar";
import { toCsv } from "@/lib/csv";
import { updateDay, type DailyLog } from "@/lib/daily";
import { monthDates } from "@/lib/dates";
import { createRecord, getSettings } from "@/lib/db";
import { finished, measures, outcomes, withUnit } from "@/lib/reports";
import { weekDates } from "@/lib/stats";

beforeEach(deleteAllData);

const load = async () => {
  const data: BackupData = (await createBackup()).data;
  return { data, settings: await getSettings(), logs: new Map<string, DailyLog>(data.dailyLogs.map((l) => [l.date, l])) };
};
const today = "2027-03-17"; // Wednesday
const march = monthDates("2027-03");

describe("calendar", () => {
  it("gathers dates from every section without storing them again", async () => {
    const c = await createRecord("courses", { name: "Course" });
    await createRecord("assessments", { courseId: c.id, title: "Same day", date: "2027-03-20", dueDate: "2027-03-20" });
    await createRecord("assessments", { courseId: c.id, title: "Two days", date: "2027-03-21", dueDate: "2027-03-22" });
    await createRecord("studyTasks", { title: "Undated" });
    await createRecord("opportunities", { name: "Open", deadlineKind: "date", deadline: "2027-03-20", interviewDates: ["2027-04-01"] });
    await createRecord("opportunities", { name: "Archived", deadlineKind: "date", deadline: "2027-03-20", archived: true });
    await createRecord("dentalAppointments", { date: "2027-01-31", completed: true });
    await createRecord("calendarEvents", { title: "Trip", date: "2027-03-19", endDate: "2027-03-21" });
    const { data, settings } = await load();
    const entries = calendarEntries(data, settings, today);
    const on = (date: string) => entriesOn(entries, date).map((e) => `${e.title}: ${e.detail}`);
    expect(on("2027-03-20")).toEqual(["Trip: ", "Open: Application deadline", "Same day: Submission, Course"]);
    expect(on("2027-03-21")).toEqual(["Trip: ", "Two days: Assessment, Course"]);
    expect(on("2027-04-01")).toEqual(["Open: Interview"]);
    expect(on("2027-04-30")).toEqual(["Dental cleaning due: Reminder only, nothing is booked"]);
    expect(entries).toHaveLength(8);
  });
});

describe("reviews", () => {
  const read = async (id: string, dates: string[], at = today) => {
    const { data, settings, logs } = await load();
    return measures(data, logs, settings, at).find((m) => m.id === id)!.of(dates);
  };

  it("never counts empty or future days as missed", async () => {
    expect(await read("creatine", march)).toEqual({ value: null, note: "0 of 0 recorded" });
    expect(await read("fajr", march)).toEqual({ value: null, note: "0 of 17 days recorded" });
    expect(await read("runs", monthDates("2027-04"))).toEqual({ value: null, note: "Hasn't started" });
    await updateDay("2027-03-01", () => ({ creatine: true }));
    await updateDay("2027-03-02", (l) => ({ creatine: false, prayers: { ...l.prayers, fajr: { status: "late", note: "" } } }));
    await updateDay("2027-03-03", (l) => ({ prayers: { ...l.prayers, fajr: { status: "onTime", note: "" } } }));
    expect(await read("creatine", march)).toEqual({ value: 50, note: "1 of 2 recorded" });
    expect(await read("fajr", march)).toEqual({ value: 1, note: "2 of 17 days recorded" });
  });

  it("counts each finished week once towards the run target", async () => {
    // March 2027 starts on a Monday, so two full weeks have finished by the 17th.
    for (const date of ["2027-03-01", "2027-03-03", "2027-03-09", "2027-03-15"]) await createRecord("runs", { date, completed: true, distanceKm: 2.5 });
    await createRecord("runs", { date: "2027-03-10", completed: false });
    expect(await read("runs", march)).toEqual({ value: 4, note: "target met in 1 of 2 finished weeks" });
    // 29 March to 4 April spans two months and belongs to April alone.
    for (const date of ["2027-03-30", "2027-04-01"]) await createRecord("runs", { date, completed: true });
    expect((await read("runs", march, "2027-04-05")).note).toBe("target met in 1 of 4 finished weeks");
    expect((await read("runs", monthDates("2027-04"), "2027-04-05")).note).toBe("target met in 1 of 1 finished week");
    expect(await read("runs", weekDates(today, 1))).toEqual({ value: 1, note: "target 2 a week" });
    expect(await read("distance", march)).toEqual({ value: 10, note: "from 4 runs with a distance" });
  });

  it("counts completions by date and says when one has no date", async () => {
    await createRecord("learningItems", { title: "Dated", status: "completed", completedDate: "2027-03-05" });
    await createRecord("learningItems", { title: "Undated", status: "completed" });
    await createRecord("learningItems", { title: "Earlier", status: "completed", completedDate: "2027-03-02" });
    await createRecord("books", { title: "Book", status: "completed", completedDate: "2027-02-28" });
    expect(await read("courses", march)).toEqual({ value: 2, note: "1 more without a completion date" });
    expect((await read("books", march)).value).toBe(0);
    const { data } = await load();
    expect(finished(data, march)).toEqual([{ label: "Learning completed", items: ["Earlier", "Dated"] }]);
  });

  it("words units naturally", () => {
    expect([withUnit(1, "runs"), withUnit(0, "runs"), withUnit(1.04, "hours"), withUnit(66.7, "%")]).toEqual(["1 run", "0 runs", "1 hour", "67%"]);
  });

  it("reports outcomes as the user set them", async () => {
    await createRecord("opportunities", { name: "a", status: "accepted", appliedDate: "2027-03-02" });
    await createRecord("opportunities", { name: "b", status: "applied", appliedDate: "2027-03-03" });
    await createRecord("opportunities", { name: "c", status: "accepted" });
    expect(outcomes((await load()).data, march)).toEqual({ applied: 2, byStatus: [["applied", 1], ["accepted", 1]] });
  });
});

describe("CSV", () => {
  const lines = async (table: Parameters<typeof toCsv>[0]) => toCsv(table, (await createBackup()).data).slice(1).trimEnd().split("\r\n");

  it("quotes text, names linked records and defuses formulas", async () => {
    const o = await createRecord("opportunities", { name: 'منحة "A", B', status: "notApplied", notes: "=HYPERLINK(1)", deadlineKind: "date", deadline: "2027-03-01" });
    await createRecord("experiences", { title: "x", opportunityId: o.id, links: [{ label: "Site", url: "https://example.org" }] });
    const [head, row] = await lines("opportunities");
    expect(head!.startsWith("Name,Organization,Type,")).toBe(true);
    expect(row).toContain('"منحة ""A"", B"');
    expect(row).toContain("2027-03-01");
    expect(row).toContain("Not applied");
    expect(row).toContain("'=HYPERLINK(1)");
    expect((await lines("experiences"))[1]).toContain('"منحة ""A"", B",x,');
    expect((await lines("experiences"))[1]).toContain('"Site, url https://example.org"');
    expect(toCsv("opportunities", (await createBackup()).data).charCodeAt(0)).toBe(0xfeff);
  });

  it("keeps not recorded blank and names self-care steps", async () => {
    await updateDay("2027-03-02", (l) => ({ prayers: { ...l.prayers, fajr: { status: "onTime", note: "" } }, selfCare: { skincare: false } }));
    const [head, row] = await lines("dailyLogs");
    const at = (name: string) => row!.split(",")[head!.split(",").indexOf(name)];
    expect([at("Date"), at("Fajr"), at("Dhuhr"), at("Creatine"), at("Skincare routine")]).toEqual(["2027-03-02", "On time", "", "", "No"]);
  });

  it("exports the headings when a table is empty", async () => {
    expect((await lines("runs"))[0]).toBe("Date,Completed,Distance km,Minutes,Route,Notes,Added");
  });
});
