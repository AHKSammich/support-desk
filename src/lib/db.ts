import { PGlite, type Transaction } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { SCHEMA } from "./schema";

export type Tx = Transaction;
/** A customer, on one visitor's desk. */
export type Who = { desk: string; email: string };

/** Small CSV reader: quoted fields, doubled quotes, commas inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { rows.at(-1)!.push(field); field = ""; }
    else if (c === "\n") { rows.at(-1)!.push(field); field = ""; rows.push([]); }
    else if (c !== "\r") field += c;
  }
  if (field || rows.at(-1)!.length) rows.at(-1)!.push(field);
  const [head = [], ...body] = rows.filter((r) => r.length > 0);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

let samples: Promise<Record<string, string>[]> | undefined;
const loadSamples = () =>
  (samples ??= readFile(path.join(process.cwd(), "data", "sample-tickets.csv"), "utf8").then(parseCsv));

export async function openDatabase(dataDir?: string): Promise<PGlite> {
  const db = await PGlite.create(dataDir ? { dataDir } : {});
  const { rows } = await db.query<{ ready: boolean }>("SELECT to_regclass('tickets') IS NOT NULL AS ready");
  if (!rows[0]?.ready) await db.exec(SCHEMA);
  return db;
}

const MAX_DESKS = 500;

/** Makes sure this visitor's desk exists, filling a new one with the sample tickets. */
export async function ensureDesk(db: PGlite, desk: string): Promise<void> {
  const seen = await db.query("UPDATE desks SET last_seen = now() WHERE id = $1", [desk]);
  if (seen.affectedRows) return;
  const rows = await loadSamples();
  // Slide the sample dates so the newest ticket is always from today.
  const shift = Date.now() - Math.max(...rows.map((r) => Date.parse(r.created!)));
  await db.transaction(async (tx) => {
    await tx.query("DELETE FROM desks WHERE last_seen < now() - interval '1 day'");
    await tx.query("DELETE FROM desks WHERE id IN (SELECT id FROM desks ORDER BY last_seen DESC OFFSET $1)", [MAX_DESKS - 1]);
    const added = await tx.query("INSERT INTO desks (id) VALUES ($1) ON CONFLICT DO NOTHING", [desk]);
    if (!added.affectedRows) return; // Two tabs opened at once.
    for (const r of rows) {
      await tx.query(
        `INSERT INTO tickets (desk, id, created, customer_email, subject, details, app_version, windows_version, antivirus,
                              category, status, priority, agent_summary)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [desk, Number(r.ticket_id!.replace("T-", "")), new Date(Date.parse(r.created!) + shift), r.customer_email, r.subject,
          r.details, r.app_version, r.windows_version, r.antivirus, r.category, r.status, r.priority, r.agent_summary],
      );
    }
  });
}

export async function resetDesk(db: PGlite, desk: string): Promise<void> {
  await db.query("DELETE FROM desks WHERE id = $1", [desk]);
  await ensureDesk(db, desk);
}

// One database per server process, kept across dev reloads.
const shared = globalThis as typeof globalThis & { supportDeskDb?: Promise<PGlite> };
export const getDb = () => (shared.supportDeskDb ??= openDatabase(process.env.DATA_DIR || undefined));

/** Runs queries as one customer. The database hides everybody else's rows. */
export function asCustomer<T>(db: PGlite, who: Who, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("SELECT set_config('app.desk', $1, true), set_config('app.email', $2, true)", [who.desk, who.email]);
    await tx.exec("SET LOCAL ROLE desk_customer");
    return work(tx);
  });
}

/** Runs queries as the shop owner, who sees every ticket on this desk. */
export function asOwner<T>(db: PGlite, desk: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("SELECT set_config('app.desk', $1, true)", [desk]);
    await tx.exec("SET LOCAL ROLE desk_owner");
    return work(tx);
  });
}
