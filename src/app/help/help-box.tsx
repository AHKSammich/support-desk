"use client";

import { useState, type FormEvent } from "react";

type Section = { guide: string; title: string; text: string };
type Line = { from: "you" | "assistant"; text: string; sections?: Section[] };
type Result = { error?: string; mode?: "ai" | "guides"; text?: string; sections?: Section[] };

const IDEAS = ["My icon stopped working, could it be antivirus?", "How do I move my licence to a new PC?", "I was charged twice"];

/** Guides are short plain text; numbered lines become a real list. */
function Guide({ text }: { text: string }) {
  const lines = text.split("\n").filter(Boolean);
  const steps = lines.filter((l) => /^\d+\. /.test(l));
  const before = lines.slice(0, steps.length ? lines.indexOf(steps[0]!) : undefined);
  const after = steps.length ? lines.slice(lines.indexOf(steps.at(-1)!) + 1) : [];
  return (
    <>
      {before.map((l) => <p key={l}>{l}</p>)}
      {steps.length > 0 && <ol>{steps.map((l) => <li key={l}>{l.replace(/^\d+\. /, "")}</li>)}</ol>}
      {after.map((l) => <p key={l}>{l}</p>)}
    </>
  );
}

export function HelpBox({ live, lines: earlier }: { live: boolean; lines: Line[] }) {
  const [lines, setLines] = useState<Line[]>(earlier);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(asked: string) {
    const text = asked.trim();
    if (!text || busy) return;
    setBusy(true);
    setQuestion("");
    setLines((l) => [...l, { from: "you", text }]);
    let reply: Line = { from: "assistant", text: "Something went wrong. Please open a ticket below." };
    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: text }),
      });
      const result = (await response.json()) as Result;
      if (result.error) reply = { from: "assistant", text: result.error };
      else if (result.mode === "ai") reply = { from: "assistant", text: result.text ?? "" };
      else if (result.sections?.length) reply = { from: "assistant", text: "These guides look closest:", sections: result.sections };
      else reply = { from: "assistant", text: "I couldn't find a guide for that. Please open a ticket below." };
    } catch {
      // Keeps the "something went wrong" message.
    }
    setLines((l) => [...l, reply]);
    setBusy(false);
  }

  return (
    <div className="chat">
      <p className="muted">
        {live ? "Answers come from an AI assistant that has read our guides. It can also open a ticket for you."
          : "This searches our guides. AI chat is switched off in this demo."}
      </p>
      <div aria-live="polite">
        {lines.map((line, i) => (
          <div key={i} className={`line ${line.from}`}>
            <p>{line.text}</p>
            {line.sections?.map((s) => (
              <article key={s.title}><h3>{s.title}</h3><Guide text={s.text} /></article>
            ))}
          </div>
        ))}
        {busy && <p className="dots" role="status"><span className="sr-only">Looking</span><i /><i /><i /></p>}
      </div>
      {lines.length === 0 && (
        <div className="ideas">
          {IDEAS.map((idea) => <button type="button" key={idea} onClick={() => ask(idea)}>{idea}</button>)}
        </div>
      )}
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void ask(question); }} className="ask">
        <label htmlFor="question" className="sr-only">Your question</label>
        <input id="question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={1000}
          placeholder="Type your question" />
        <button disabled={busy}>Ask</button>
      </form>
    </div>
  );
}
