import { z } from "zod";
import type { PGlite } from "@electric-sql/pglite";
import { asCustomer, asOwner, type Who } from "./db";
import { CATEGORIES, PRIORITIES, STATUSES } from "./schema";

export type Ticket = {
  id: number; created: Date; customer_email: string; subject: string; details: string; app_version: string;
  windows_version: string; antivirus: string; category: string; status: string; priority: string; agent_summary: string;
};

export const NewTicket = z.object({
  subject: z.string().trim().min(1).max(120),
  details: z.string().trim().min(1).max(4000),
  category: z.enum(CATEGORIES),
  app_version: z.string().trim().max(20).default(""),
  windows_version: z.string().trim().max(40).default(""),
  antivirus: z.string().trim().max(60).default(""),
  agent_summary: z.string().trim().max(600).default(""),
});
export type NewTicket = z.infer<typeof NewTicket>;

export const TicketChange = z.object({ status: z.enum(STATUSES), priority: z.enum(PRIORITIES) });

const MAX_TICKETS_PER_DAY = 10;
export class TooManyTickets extends Error {}

/** The desk and email always come from the session, never from the form or the chat. */
export function createTicket(db: PGlite, who: Who, input: NewTicket): Promise<number> {
  return asCustomer(db, who, async (tx) => {
    const today = await tx.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM tickets WHERE created > now() - interval '1 day' AND id > 1000");
    if (today.rows[0]!.n >= MAX_TICKETS_PER_DAY) throw new TooManyTickets();
    const { rows } = await tx.query<{ id: number }>(
      `INSERT INTO tickets (desk, customer_email, subject, details, app_version, windows_version, antivirus, category, agent_summary)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [who.desk, who.email, input.subject, input.details, input.app_version, input.windows_version, input.antivirus, input.category,
        input.agent_summary]);
    return rows[0]!.id;
  });
}

export const myTickets = (db: PGlite, who: Who) =>
  asCustomer(db, who, async (tx) =>
    (await tx.query<Ticket>("SELECT * FROM tickets ORDER BY created DESC, id DESC")).rows);

export const myTicket = (db: PGlite, who: Who, id: number) =>
  asCustomer(db, who, async (tx) =>
    (await tx.query<Ticket>("SELECT * FROM tickets WHERE id = $1", [id])).rows[0]);

export type Filters = { status?: string; category?: string; antivirus?: string; app_version?: string };

export const allTickets = (db: PGlite, desk: string, f: Filters = {}) =>
  asOwner(db, desk, async (tx) =>
    (await tx.query<Ticket>(
      `SELECT * FROM tickets
       WHERE ($1 = '' OR status = $1 OR ($1 = 'Open' AND status <> 'Solved'))
         AND ($2 = '' OR category = $2) AND ($3 = '' OR antivirus = $3) AND ($4 = '' OR app_version = $4)
       ORDER BY (status = 'Solved'), (priority = 'High') DESC, created DESC, id DESC`,
      [f.status ?? "", f.category ?? "", f.antivirus ?? "", f.app_version ?? ""])).rows);

export const anyTicket = (db: PGlite, desk: string, id: number) =>
  asOwner(db, desk, async (tx) => (await tx.query<Ticket>("SELECT * FROM tickets WHERE id = $1", [id])).rows[0]);

export const changeTicket = (db: PGlite, desk: string, id: number, change: z.infer<typeof TicketChange>) =>
  asOwner(db, desk, async (tx) =>
    (await tx.query("UPDATE tickets SET status = $2, priority = $3 WHERE id = $1", [id, change.status, change.priority]))
      .affectedRows === 1);

export const antivirusNames = (db: PGlite, desk: string) =>
  asOwner(db, desk, async (tx) =>
    (await tx.query<{ antivirus: string }>("SELECT DISTINCT antivirus FROM tickets WHERE antivirus <> '' ORDER BY 1"))
      .rows.map((r) => r.antivirus));

export type Repeat = { field: "antivirus" | "app_version"; value: string; open: number; solved: number; ids: number[] };

/**
 * Open tickets from the last 14 days that have something in common. Plain counting, no AI:
 * it is exact, it costs nothing, and the owner can check it against the list.
 */
export const repeatProblems = (db: PGlite, desk: string) =>
  asOwner(db, desk, async (tx) =>
    (await tx.query<Repeat>(
      `SELECT field, value,
              count(*) FILTER (WHERE status <> 'Solved')::int AS open,
              count(*) FILTER (WHERE status = 'Solved')::int AS solved,
              array_agg(id ORDER BY id) FILTER (WHERE status <> 'Solved') AS ids
       FROM tickets CROSS JOIN LATERAL (VALUES ('antivirus', antivirus), ('app_version', app_version)) AS s(field, value)
       WHERE created > now() - interval '14 days' AND value <> ''
       GROUP BY field, value
       HAVING count(*) FILTER (WHERE status <> 'Solved') >= 3
       ORDER BY open DESC, solved, field, value`)).rows);
