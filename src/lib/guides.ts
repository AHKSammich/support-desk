import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export type Section = { guide: string; title: string; text: string };

export async function readGuides(): Promise<string[]> {
  const dir = path.join(process.cwd(), "data", "guides");
  const names = (await readdir(dir)).filter((n) => n.endsWith(".md")).sort();
  return Promise.all(names.map((n) => readFile(path.join(dir, n), "utf8")));
}

export function splitSections(guides: string[]): Section[] {
  return guides.flatMap((g) => {
    const [head = "", ...parts] = g.replace(/\r/g, "").split(/^## /m);
    const [h1 = "", ...intro] = head.trim().split("\n");
    const guide = h1.replace(/^# /, "");
    const sections = parts.map((p) => {
      const [title = "", ...body] = p.trim().split("\n");
      return { guide, title, text: body.join("\n").trim() };
    });
    const text = intro.join("\n").trim();
    return text ? [{ guide, title: guide, text }, ...sections] : sections;
  });
}

const STOP = new Set(("a an and are can do does for from have how i in is it me my not of on or that the this to " +
  "was what when where why will with you your sortwell").split(" "));
const words = (s: string) =>
  (s.toLowerCase().match(/[a-z0-9.]+/g) ?? []).map((w) => w.replace(/\.$/, "").replace(/(ing|ed|es|s)$/, ""))
    .filter((w) => w.length > 1 && !STOP.has(w));

/** Free fallback when AI chat is off: rank guide sections by shared words, titles counting most. */
export function searchGuides(sections: Section[], question: string, limit = 2): Section[] {
  const asked = new Set(words(question));
  const found = sections
    .map((s) => {
      const title = new Set(words(s.title));
      const body = new Set(words(`${s.guide} ${s.text}`));
      let score = 0;
      for (const w of asked) score += title.has(w) ? 3 : body.has(w) ? 1 : 0;
      return { s, score };
    })
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.s);
  // An introduction explains the problem; the section after it says what to do.
  const first = found[0];
  const next = first && first.title === first.guide ? sections[sections.indexOf(first) + 1] : undefined;
  return first && next?.guide === first.guide ? [first, next] : found;
}
