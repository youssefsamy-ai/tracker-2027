import { db } from "./db";
import { schemas, type Rec } from "./schema";

export type DailyLog = Rec<"dailyLogs">;
export type Change = Partial<Omit<DailyLog, "id" | "date" | "createdAt" | "updatedAt">>;

const blankLog = (date: string, now: string): DailyLog =>
  schemas.dailyLogs.parse({ id: date, date, createdAt: now, updatedAt: now });

const content = ({ createdAt: _c, updatedAt: _u, ...rest }: DailyLog) => JSON.stringify(rest);

/**
 * Changes one day inside a transaction, so quick taps never overwrite each other.
 * A day whose last entry is cleared is removed: it goes back to "not recorded".
 */
export async function updateDay(date: string, change: (log: DailyLog) => Change): Promise<void> {
  await db.transaction("rw", db.dailyLogs, async () => {
    const now = new Date().toISOString();
    const log = (await db.dailyLogs.get(date)) ?? blankLog(date, now);
    const next = schemas.dailyLogs.parse({ ...log, ...change(log), updatedAt: now });
    if (content(next) === content(blankLog(date, now))) await db.dailyLogs.delete(date);
    else await db.dailyLogs.put(next);
  });
}

type ReadingInput = Pick<Rec<"readingLogs">, "bookId" | "date" | "pages" | "minutes" | "notes">;

async function movePage(bookId: string | null, pages: number) {
  const book = bookId && pages ? await db.books.get(bookId) : undefined;
  if (!book) return;
  const page = Math.max(0, Math.round(book.currentPage + pages));
  await db.books.put({
    ...book,
    currentPage: book.totalPages ? Math.min(page, book.totalPages) : page,
    updatedAt: new Date().toISOString(),
  });
}

/** Saves a reading entry and moves the book's current page to match. */
export async function saveReading(id: string | null, input: ReadingInput): Promise<void> {
  await db.transaction("rw", db.readingLogs, db.books, async () => {
    const now = new Date().toISOString();
    const old = id ? await db.readingLogs.get(id) : undefined;
    if (id && !old) throw new Error("This entry no longer exists.");
    const next = schemas.readingLogs.parse({
      ...input, id: id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? now, updatedAt: now,
    });
    await db.readingLogs.put(next);
    const before = old?.pages ?? 0;
    const after = next.pages ?? 0;
    if (old && old.bookId === next.bookId) await movePage(next.bookId, after - before);
    else {
      if (old) await movePage(old.bookId, -before);
      await movePage(next.bookId, after);
    }
  });
}

export async function deleteReading(id: string): Promise<void> {
  await db.transaction("rw", db.readingLogs, db.books, async () => {
    const old = await db.readingLogs.get(id);
    if (!old) return;
    await db.readingLogs.delete(id);
    await movePage(old.bookId, -(old.pages ?? 0));
  });
}
