import { DEMO_USERS } from "@/lib/session";
import { signIn } from "./actions";
import { Board } from "./board";
import { Face } from "./parts";

const ABOUT: Record<string, string> = {
  "priya@example.com": "A customer whose desktop icon stopped working",
  "victor@example.com": "A customer whose app won't start",
  "owner@example.com": "Sees every ticket and works out what's behind them",
};
const CALLS = ["Desktop icon does nothing", "Update failed", "Sortwell uninstalled itself?", "Error at startup",
  "Reinstalled twice, still broken"].map((label, i) => ({ id: i + 1, label }));

export default function Home() {
  return (
    <>
      <div className="hero">
        <div>
          <h1>Five complaints. One cause.</h1>
          <p className="lead">
            A support desk for people who sell software on their own. Customers get answers or open a ticket. You see which
            problems are really the same problem.
          </p>
        </div>
        <Board calls={CALLS} caption="Five customers, five different complaints, and the same antivirus on every PC."
          causes={[{ key: "n", kind: "Antivirus", label: "Norvane Shield", note: "5 open, 0 solved", ids: [1, 2, 3, 4, 5] }]} />
      </div>
      <h2>Pick a seat</h2>
      <div className="cards">
        {DEMO_USERS.map((u) => (
          <form action={signIn} key={u.email}>
            <button className={`card ${u.role}`} name="email" value={u.email}>
              <Face email={u.email} /><strong>{u.name}</strong><span>{ABOUT[u.email]}</span>
            </button>
          </form>
        ))}
      </div>
      <p className="muted">No passwords. Open a ticket as a customer, then switch to the shop owner to see it arrive.</p>
    </>
  );
}
