import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { currentSession } from "@/lib/auth";
import { answer, takeDailyTurn, type Send } from "@/lib/chat";
import { ensureDesk, getDb } from "@/lib/db";
import { readGuides, searchGuides, splitSections } from "@/lib/guides";

const Body = z.object({ question: z.string().trim().min(1).max(1000) });
let client: Anthropic | undefined;

export async function POST(request: Request) {
  const session = await currentSession();
  const user = session?.user;
  if (!session || user?.role !== "customer") return Response.json({ error: "Please sign in." }, { status: 401 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Please type a question under 1,000 characters." }, { status: 400 });

  const { question } = body.data;
  const guides = await readGuides();
  if (process.env.LIVE_CHAT !== "on") {
    return Response.json({ mode: "guides", sections: searchGuides(splitSections(guides), question) });
  }

  const db = await getDb();
  await ensureDesk(db, session.desk);
  if (!(await takeDailyTurn(db, Number(process.env.LIVE_CHAT_DAILY_LIMIT ?? 50) || 0))) {
    return Response.json({ error: "The chat has reached today's limit. Please open a ticket." }, { status: 429 });
  }
  try {
    client ??= new Anthropic();
    const api = client;
    const send: Send = (params) => api.beta.messages.create(params);
    return Response.json({ mode: "ai", ...(await answer({ db, who: { desk: session.desk, email: user.email }, question, guides, send })) });
  } catch (error) {
    if (!(error instanceof Anthropic.AnthropicError)) throw error;
    console.error("Chat failed:", error instanceof Anthropic.APIError ? error.status : error.name);
    return Response.json({ error: "The chat isn't available right now. Please open a ticket." }, { status: 503 });
  }
}
