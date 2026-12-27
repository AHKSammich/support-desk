import type { Ticket } from "@/lib/tickets";

export const Badge = ({ value }: { value: string }) =>
  <span className={`badge ${value.toLowerCase().split(" ")[0]}`}>{value}</span>;

export const day = (d: Date) =>
  new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);

const TINTS = ["coral", "marigold", "sky", "mint", "pink"];
export function Face({ email }: { email: string }) {
  const n = [...email].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  return <span className={`face ${TINTS[n % TINTS.length]}`} aria-hidden="true">{email[0]!.toUpperCase()}</span>;
}

export function TicketFacts({ t }: { t: Ticket }) {
  const facts = [["Opened", day(t.created)], ["Category", t.category], ["Sortwell version", t.app_version],
    ["Windows", t.windows_version], ["Antivirus", t.antivirus]];
  return (
    <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || "Not given"}</dd></div>)}</dl>
  );
}
