import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { CATEGORIES, STATUSES } from "@/lib/schema";
import { allTickets, antivirusNames, repeatProblems, type Filters } from "@/lib/tickets";
import { resetDemo } from "../actions";
import { Board } from "../board";
import { Badge, day, Face } from "../parts";

const LABEL = { antivirus: "Antivirus", app_version: "Sortwell version" } as const;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const { db, desk } = await requireOwner();
  const q = await searchParams;
  const filters: Filters = {
    status: one(q.status), category: one(q.category), antivirus: one(q.antivirus), app_version: one(q.app_version),
  };
  const [everything, tickets, repeats, antivirus] =
    await Promise.all([allTickets(db, desk), allTickets(db, desk, filters), repeatProblems(db, desk), antivirusNames(db, desk)]);
  const top = repeats[0];
  const filtered = Object.values(filters).some(Boolean);
  const inGroups = new Set(repeats.flatMap((r) => r.ids));
  // Tickets that share the biggest cause sit together, so its cords don't cross the others.
  const calls = everything.filter((t) => inGroups.has(t.id))
    .sort((a, b) => Number(top!.ids.includes(b.id)) - Number(top!.ids.includes(a.id)) || b.id - a.id).slice(0, 14)
    .map((t) => ({ id: t.id, label: t.subject, href: `/admin/${t.id}` }));
  const causes = repeats.slice(0, 5).map((r) => ({
    key: r.field + r.value, kind: LABEL[r.field], label: r.value, note: `${r.open} open, ${r.solved} solved`, ids: r.ids,
    href: `/admin?${new URLSearchParams({ status: "Open", [r.field]: r.value })}#tickets`,
  }));

  return (
    <>
      <h1>{top ? `${top.open} open tickets share ${top.field === "antivirus" ? top.value : `version ${top.value}`}` : "Nothing is repeating right now"}</h1>
      {top && (
        <Board key={everything.map((t) => t.id + t.status).join()} calls={calls} causes={causes}
          caption="Groups of 3 or more open tickets from the last 14 days. A shared detail is a clue, not proof." />
      )}

      <section id="tickets">
        <h2>Tickets</h2>
        <div className="counts">
          {STATUSES.map((s) => {
            const n = everything.filter((t) => t.status === s).length;
            return (
              <Link href={`/admin?${new URLSearchParams({ status: s })}#tickets`} key={s} style={{ flexGrow: Math.max(n, 1) }}
                className={s.toLowerCase().split(" ")[0]}>
                <strong>{n}</strong> {s}
              </Link>
            );
          })}
        </div>
        <form className="filters" action="/admin#tickets">
          <label>Status
            <select name="status" defaultValue={filters.status}>
              <option value="">All</option><option value="Open">Not solved</option>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>Category
            <select name="category" defaultValue={filters.category}>
              <option value="">All</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Antivirus
            <select name="antivirus" defaultValue={filters.antivirus}>
              <option value="">All</option>{antivirus.map((a) => <option key={a}>{a}</option>)}
            </select>
          </label>
          {filters.app_version && <input type="hidden" name="app_version" value={filters.app_version} />}
          <button>Filter</button>
          {filtered && <Link href="/admin#tickets">Clear</Link>}
        </form>
        <p className="muted">
          {tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
          {filters.app_version && `, Sortwell version ${filters.app_version}`}
        </p>
        <ul className="tickets">
          {tickets.map((t) => (
            <li key={t.id} className={t.status === "Solved" ? "done" : ""}>
              <Face email={t.customer_email} />
              <div>
                <Link href={`/admin/${t.id}`}>{t.subject}</Link>
                <span className="muted">T-{t.id}, {day(t.created)}, {t.customer_email}</span>
              </div>
              {t.priority === "High" && t.status !== "Solved" && <Badge value="High" />}
              <Badge value={t.status} />
            </li>
          ))}
        </ul>
        <form action={resetDemo}><button className="link">Reset my demo data</button></form>
      </section>
    </>
  );
}
