import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { answer, chatLines, SORRY, takeDailyTurn, type Send } from "@/lib/chat";
import { asCustomer, asOwner, ensureDesk, openDatabase, parseCsv, resetDesk } from "@/lib/db";
import { readGuides, searchGuides, splitSections } from "@/lib/guides";
import { makeToken, MAX_AGE_SECONDS, readToken } from "@/lib/session";
import { allTickets, changeTicket, createTicket, myTicket, myTickets, NewTicket, repeatProblems, TooManyTickets } from "@/lib/tickets";

const DESK = "desk-one";
const PRIYA = { desk: DESK, email: "priya@example.com" };
const VICTOR = { desk: DESK, email: "victor@example.com" };
const ticket = (over: Partial<NewTicket> = {}) => NewTicket.parse({ subject: "Help", details: "It broke", category: "Bug", ...over });

// Every test gets its own copy of one prepared database.
let base: PGlite;
let db: PGlite;
beforeAll(async () => { base = await openDatabase(); await ensureDesk(base, DESK); });
beforeEach(async () => { db = (await base.clone()) as PGlite; });
afterEach(() => db.close());

describe("customers are kept apart", () => {
  it("shows a customer only their own tickets", async () => {
    expect((await myTickets(db, PRIYA)).map((t) => t.customer_email)).toEqual([PRIYA.email]);
  });
  it("hides another customer's ticket even when the number is known", async () => {
    const [victors] = await myTickets(db, VICTOR);
    expect(await myTicket(db, VICTOR, victors!.id)).toBeDefined();
    expect(await myTicket(db, PRIYA, victors!.id)).toBeUndefined();
  });
  it("shows nothing when no customer is set", async () => {
    expect(await myTickets(db, { desk: DESK, email: "" })).toEqual([]);
  });
  it("refuses a ticket written under someone else's email", async () => {
    await expect(asCustomer(db, PRIYA, (tx) => tx.query(
      "INSERT INTO tickets (desk, customer_email, subject, details, category) VALUES ($1, $2, 'x', 'x', 'Bug')", [DESK, VICTOR.email],
    ))).rejects.toThrow(/row-level security/);
  });
  it.each([
    ["change a ticket", "UPDATE tickets SET status = 'Solved'"],
    ["delete a ticket", "DELETE FROM tickets"],
    ["choose a priority", `INSERT INTO tickets (desk, customer_email, subject, details, category, priority) VALUES ('${DESK}', '${PRIYA.email}', 'x', 'x', 'Bug', 'High')`],
  ])("does not let a customer %s", async (_, sql) => {
    await expect(asCustomer(db, PRIYA, (tx) => tx.query(sql))).rejects.toThrow(/permission denied/);
  });
  it("forgets the customer after each request", async () => {
    await myTickets(db, PRIYA);
    const { rows } = await db.query<{ who: string; email: string }>("SELECT current_user AS who, current_setting('app.email', true) AS email");
    expect(rows[0]).toEqual({ who: "postgres", email: "" });
  });
});

describe("visitors are kept apart", () => {
  const OTHER = { desk: "desk-two", email: PRIYA.email };
  beforeEach(() => ensureDesk(db, OTHER.desk));

  it("gives each visitor their own copy of the sample tickets", async () => {
    expect(await allTickets(db, DESK)).toHaveLength(16);
    expect(await allTickets(db, OTHER.desk)).toHaveLength(16);
  });
  it("hides a new ticket from the same demo customer and the owner on another desk", async () => {
    const id = await createTicket(db, PRIYA, ticket({ subject: "Private" }));
    expect(await myTicket(db, PRIYA, id)).toBeDefined();
    expect(await myTicket(db, OTHER, id)).toBeUndefined();
    expect((await allTickets(db, OTHER.desk)).some((t) => t.subject === "Private")).toBe(false);
  });
  it("changes only the visitor's own copy", async () => {
    await changeTicket(db, DESK, 110, { status: "Solved", priority: "Low" });
    expect((await myTicket(db, { ...OTHER, email: VICTOR.email }, 110))!.status).toBe("New");
  });
  it("limits even an owner query with no filter to their own desk", async () => {
    const { rows } = await asOwner(db, DESK, (tx) => tx.query<{ desk: string }>("SELECT DISTINCT desk FROM tickets"));
    expect(rows).toEqual([{ desk: DESK }]);
  });
  it("resets one desk and leaves the other alone", async () => {
    const id = await createTicket(db, PRIYA, ticket());
    const kept = await createTicket(db, OTHER, ticket());
    await resetDesk(db, DESK);
    expect(await myTicket(db, PRIYA, id)).toBeUndefined();
    expect(await myTicket(db, OTHER, kept)).toBeDefined();
  });
  it("throws away desks nobody has used for a day", async () => {
    await db.query("UPDATE desks SET last_seen = now() - interval '25 hours' WHERE id = $1", [OTHER.desk]);
    await ensureDesk(db, "desk-three");
    expect(await allTickets(db, OTHER.desk)).toEqual([]);
    expect(await allTickets(db, DESK)).toHaveLength(16);
  });
});

describe("tickets", () => {
  it.each([
    [{ subject: "Charged twice" }, "High"], [{ subject: "I want a REFUND" }, "High"],
    [{ category: "Billing" as const }, "High"], [{}, "Normal"],
  ])("sets the priority for %o to %s", async (over, priority) => {
    const id = await createTicket(db, PRIYA, ticket(over));
    expect((await myTicket(db, PRIYA, id))!.priority).toBe(priority);
  });
  it("stops one customer at 10 a day without stopping others", async () => {
    for (let i = 0; i < 10; i++) await createTicket(db, PRIYA, ticket());
    await expect(createTicket(db, PRIYA, ticket())).rejects.toBeInstanceOf(TooManyTickets);
    await expect(createTicket(db, VICTOR, ticket())).resolves.toBeGreaterThan(1000);
  });
  it("filters for the owner", async () => {
    expect(await allTickets(db, DESK)).toHaveLength(16);
    expect(await allTickets(db, DESK, { status: "Open", antivirus: "Norvane Shield" })).toHaveLength(5);
  });
});

describe("repeat problems", () => {
  it("puts the shared antivirus first", async () => {
    expect((await repeatProblems(db, DESK))[0]).toEqual({ field: "antivirus", value: "Norvane Shield", open: 5, solved: 0, ids: [103, 105, 107, 110, 113] });
  });
  it("drops the group once fewer than 3 are open", async () => {
    const norvane = await allTickets(db, DESK, { antivirus: "Norvane Shield" });
    for (const t of norvane.slice(0, 3)) expect(await changeTicket(db, DESK, t.id, { status: "Solved", priority: "Normal" })).toBe(true);
    expect((await repeatProblems(db, DESK)).some((r) => r.value === "Norvane Shield")).toBe(false);
  });
  it("ignores tickets older than 14 days", async () => {
    await db.query("UPDATE tickets SET created = created - interval '15 days'");
    expect(await repeatProblems(db, DESK)).toEqual([]);
  });
});

describe("sessions", () => {
  it("accepts its own token and takes the role from the server", () => {
    expect(readToken(makeToken(DESK, PRIYA.email))).toMatchObject({ desk: DESK, user: { email: PRIYA.email, role: "customer" } });
  });
  it("rejects edited, expired, unknown and empty tokens", () => {
    const [body, mac] = makeToken(DESK, PRIYA.email).split(".") as [string, string];
    const forged = Buffer.from(JSON.stringify({ desk: DESK, email: "owner@example.com", exp: Date.now() + 1e6 })).toString("base64url");
    expect(readToken(`${forged}.${mac}`)).toBeNull();
    expect(readToken(`${body}.x`)).toBeNull();
    expect(readToken(makeToken(DESK, PRIYA.email), Date.now() + MAX_AGE_SECONDS * 1000 + 1000)).toBeNull();
    expect(readToken(makeToken(DESK, "nobody@example.com"))).toEqual({ desk: DESK, user: null });
    expect(readToken(undefined)).toBeNull();
  });
});

describe("guide search", () => {
  it.each([
    ["How do I move my licence to a new PC?", "Move to a new PC"],
    ["I was charged twice", "Charged twice"],
    ["My icon stopped working, could it be antivirus?", "Check for it"],
    ["Sortwell vanished, is it my antivirus quarantine?", "Check for it"],
  ])("answers %s", async (question, title) => {
    expect(searchGuides(splitSections(await readGuides()), question).map((s) => s.title)).toContain(title);
  });
  it("finds nothing for a question the guides don't cover", async () => {
    expect(searchGuides(splitSections(await readGuides()), "Does it work on a Mac?")).toEqual([]);
  });
});

describe("AI chat (with a stand-in for the API)", () => {
  type Res = Awaited<ReturnType<Send>>;
  const says = (text: string, stop_reason = "end_turn") => ({ stop_reason, content: [{ type: "text", text }] }) as unknown as Res;
  const opens = (input: object) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "open_ticket", input }] }) as unknown as Res;
  const fields = { subject: "Gone", details: "It vanished", category: "Bug", app_version: "", windows_version: "", antivirus: "", agent_summary: "Vanished." };
  const run = (replies: Res[], who = PRIYA) => {
    const sent: Parameters<Send>[0][] = [];
    const send: Send = async (p) => { sent.push(structuredClone(p)); return replies.shift()!; };
    return { sent, reply: answer({ db, who, question: "Help", guides: ["# Guide"], send }) };
  };

  it("opens the ticket under the signed-in email, whatever the model sends", async () => {
    const { reply, sent } = run([opens({ ...fields, customer_email: VICTOR.email }), says("Opened it.")]);
    const { ticketId, text } = await reply;
    expect(text).toBe("Opened it.");
    expect((await myTicket(db, PRIYA, ticketId!))!.customer_email).toBe(PRIYA.email);
    expect(await myTickets(db, VICTOR)).toHaveLength(1);
    expect(JSON.stringify(sent[1]!.messages.at(-1))).toContain(`T-${ticketId}`);
  });
  it("opens only one ticket per question", async () => {
    await run([opens(fields), opens(fields), says("Done.")]).reply;
    expect(await myTickets(db, PRIYA)).toHaveLength(2);
  });
  it("saves nothing from an invalid ticket", async () => {
    await run([opens({ ...fields, category: "Nonsense" }), says("Sorry.")]).reply;
    expect(await myTickets(db, PRIYA)).toHaveLength(1);
  });
  it.each(["refusal", "max_tokens", "schema_enforcement_failed"])("uses none of a reply that ended with %s", async (stop) => {
    expect((await run([says("half an ans", stop)]).reply).text).toBe(SORRY);
    expect(await chatLines(db, PRIYA)).toEqual([]);
  });
  it("remembers the chat, for that customer only", async () => {
    await run([says("Hello.")]).reply;
    const { reply, sent } = run([says("Again.")]);
    await reply;
    expect(sent[0]!.messages).toHaveLength(3);
    expect(await chatLines(db, PRIYA)).toHaveLength(4);
    expect(await chatLines(db, VICTOR)).toEqual([]);
  });
  it("stops at the daily limit", async () => {
    expect([await takeDailyTurn(db, 2), await takeDailyTurn(db, 2), await takeDailyTurn(db, 2)]).toEqual([true, true, false]);
    expect(await takeDailyTurn(db, 0)).toBe(false);
  });
});

it("reads quoted CSV fields", () => {
  expect(parseCsv('a,b\r\n"x, ""y""",2\r\n')).toEqual([{ a: 'x, "y"', b: "2" }]);
});
