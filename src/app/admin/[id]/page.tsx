import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { PRIORITIES, STATUSES } from "@/lib/schema";
import { allTickets, anyTicket } from "@/lib/tickets";
import { updateTicket } from "../../actions";
import { Badge, Face, TicketFacts } from "../../parts";

export default async function OwnerTicket({ params }: { params: Promise<{ id: string }> }) {
  const { db, desk } = await requireOwner();
  const { id } = await params;
  const t = /^\d{1,9}$/.test(id) ? await anyTicket(db, desk, Number(id)) : undefined;
  if (!t) notFound();
  const same = t.antivirus
    ? (await allTickets(db, desk, { status: "Open", antivirus: t.antivirus })).filter((other) => other.id !== t.id) : [];
  return (
    <>
      <p className="back"><Link href="/admin">Back to dashboard</Link></p>
      <div className="split">
        <article className="slip">
          <p className="muted who"><Face email={t.customer_email} /> T-{t.id}, {t.customer_email} <Badge value={t.status} /></p>
          <h1>{t.subject}</h1>
          <p className="details">{t.details}</p>
          {t.agent_summary && <p className="summary"><strong>Summary</strong> {t.agent_summary}</p>}
          <TicketFacts t={t} />
          <form action={updateTicket.bind(null, t.id)} className="filters" key={t.status + t.priority}>
            <label>Status
              <select name="status" defaultValue={t.status}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
            </label>
            <label>Priority
              <select name="priority" defaultValue={t.priority}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
            </label>
            <button>Save</button>
          </form>
        </article>
        <aside>
          <h2>{same.length ? `${same.length} other open ${same.length === 1 ? "ticket mentions" : "tickets mention"} ${t.antivirus}` : "No other open tickets share its antivirus"}</h2>
          <ul className="tickets">
            {same.map((other) => (
              <li key={other.id}><Face email={other.customer_email} /><div><Link href={`/admin/${other.id}`}>{other.subject}</Link></div></li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}
