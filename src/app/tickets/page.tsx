import Link from "next/link";
import { requireCustomer } from "@/lib/auth";
import { myTickets } from "@/lib/tickets";
import { Badge, day } from "../parts";

export default async function Tickets() {
  const { db, who } = await requireCustomer();
  const tickets = await myTickets(db, who);
  return (
    <>
      <h1>My tickets</h1>
      {tickets.length === 0 && <p>You haven&apos;t opened any yet.</p>}
      <ul className="tickets">
        {tickets.map((t) => (
          <li key={t.id}>
            <Link href={`/tickets/${t.id}`}>{t.subject}</Link>
            <span className="muted">T-{t.id}, {day(t.created)}</span><Badge value={t.status} />
          </li>
        ))}
      </ul>
    </>
  );
}
