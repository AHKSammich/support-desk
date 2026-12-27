import { notFound } from "next/navigation";
import { requireCustomer } from "@/lib/auth";
import { myTicket } from "@/lib/tickets";
import { Badge, TicketFacts } from "../../parts";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { db, who } = await requireCustomer();
  const { id } = await params;
  const ticket = /^\d{1,9}$/.test(id) ? await myTicket(db, who, Number(id)) : undefined;
  // Someone else's ticket and a made-up number look exactly the same.
  if (!ticket) notFound();
  return (
    <>
      <article className="slip">
      <p className="muted">T-{ticket.id} <Badge value={ticket.status} /></p>
      <h1>{ticket.subject}</h1>
      <p className="details">{ticket.details}</p>
      <TicketFacts t={ticket} />
      </article>
    </>
  );
}
