"use client";

import { useActionState } from "react";
import { CATEGORIES } from "@/lib/schema";
import { submitTicket } from "../actions";

export function TicketForm() {
  const [state, action, busy] = useActionState(submitTicket, { error: "" });
  return (
    <form action={action} className="ticket-form">
      <label>Subject<input name="subject" required maxLength={120} /></label>
      <label>Category
        <select name="category" required defaultValue="">
          <option value="" disabled>Choose one</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="wide">What happened?<textarea name="details" required maxLength={4000} rows={4} /></label>
      <label>Sortwell version<input name="app_version" maxLength={20} placeholder="4.2" /></label>
      <label>Windows version<input name="windows_version" maxLength={40} placeholder="Windows 11" /></label>
      <label>Antivirus<input name="antivirus" maxLength={60} placeholder="Norvane Shield" /></label>
      {state.error && <p role="alert" className="error wide">{state.error}</p>}
      <button disabled={busy}>Open ticket</button>
    </form>
  );
}
