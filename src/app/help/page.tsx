import { requireCustomer } from "@/lib/auth";
import { chatLines } from "@/lib/chat";
import { newChat } from "../actions";
import { HelpBox } from "./help-box";
import { TicketForm } from "./ticket-form";

export default async function Help() {
  const { db, user, who } = await requireCustomer();
  const live = process.env.LIVE_CHAT === "on";
  const lines = live ? await chatLines(db, who) : [];
  return (
    <>
      <h1>What&apos;s going wrong, {user.name}?</h1>
      <div className="split">
        <section>
          <HelpBox live={live} lines={lines} key={lines.length === 0 ? "empty" : "chat"} />
          {live && <form action={newChat}><button className="link">Start a new chat</button></form>}
        </section>
        <section className="slip">
          <h2>Open a ticket</h2>
          <TicketForm />
        </section>
      </div>
    </>
  );
}
