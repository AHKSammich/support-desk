"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentSession, requireCustomer, requireOwner } from "@/lib/auth";
import { saveHistory } from "@/lib/chat";
import { resetDesk } from "@/lib/db";
import { COOKIE, DEMO_USERS, makeToken, MAX_AGE_SECONDS } from "@/lib/session";
import { changeTicket, createTicket, NewTicket, TicketChange, TooManyTickets } from "@/lib/tickets";

async function setSession(desk: string, email: string | null) {
  (await cookies()).set(COOKIE, makeToken(desk, email), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE_SECONDS,
  });
}

/** Switching accounts keeps the visitor's desk, so the owner sees the tickets they just opened as a customer. */
export async function signIn(form: FormData) {
  const user = DEMO_USERS.find((u) => u.email === form.get("email"));
  if (!user) redirect("/");
  const session = await currentSession();
  await setSession(session?.desk ?? randomUUID(), user.email);
  redirect(user.role === "owner" ? "/admin" : "/help");
}

export async function signOut() {
  const session = await currentSession();
  if (session) await setSession(session.desk, null);
  redirect("/");
}

export async function submitTicket(_: { error: string }, form: FormData): Promise<{ error: string }> {
  const { db, who } = await requireCustomer();
  const { agent_summary: _ignored, ...fields } = Object.fromEntries(form);
  const ticket = NewTicket.safeParse(fields);
  if (!ticket.success) return { error: "Please fill in the subject, the category and what happened." };
  let id: number;
  try {
    id = await createTicket(db, who, ticket.data);
  } catch (error) {
    if (error instanceof TooManyTickets) return { error: "You've opened 10 tickets today. Please try again tomorrow." };
    throw error;
  }
  redirect(`/tickets/${id}`);
}

export async function updateTicket(id: number, form: FormData) {
  const { db, desk } = await requireOwner();
  await changeTicket(db, desk, ticketNumber(id), TicketChange.parse(Object.fromEntries(form)));
  revalidatePath("/admin", "layout");
}

export async function resetDemo() {
  const { db, desk } = await requireOwner();
  await resetDesk(db, desk);
  redirect("/admin");
}

export async function newChat() {
  const { db, who } = await requireCustomer();
  await saveHistory(db, who, []);
  revalidatePath("/help");
}

function ticketNumber(id: unknown): number {
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1) throw new Error("Bad ticket number");
  return id;
}
