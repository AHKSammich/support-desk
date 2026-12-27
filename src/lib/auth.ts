import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ensureDesk, getDb } from "./db";
import { COOKIE, readToken } from "./session";

export const currentSession = async () => readToken((await cookies()).get(COOKIE)?.value);

export async function requireCustomer() {
  const session = await currentSession();
  if (!session?.user) redirect("/");
  if (session.user.role !== "customer") redirect("/admin");
  const db = await getDb();
  await ensureDesk(db, session.desk);
  return { db, user: session.user, who: { desk: session.desk, email: session.user.email } };
}

/** Anyone who isn't the owner gets the same "not found" as a page that doesn't exist. */
export async function requireOwner() {
  const session = await currentSession();
  if (session?.user?.role !== "owner") notFound();
  const db = await getDb();
  await ensureDesk(db, session.desk);
  return { db, desk: session.desk };
}
