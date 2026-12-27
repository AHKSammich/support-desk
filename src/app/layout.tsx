import type { Metadata } from "next";
import { Barlow, Barlow_Semi_Condensed } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { currentSession } from "@/lib/auth";
import { signOut } from "./actions";
import "./globals.css";

const text = Barlow({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--text" });
const display = Barlow_Semi_Condensed({ subsets: ["latin"], weight: ["600", "700"], variable: "--display" });

export const metadata: Metadata = {
  title: "Support Desk",
  description: "A support desk for people who sell software on their own. Demo with made-up data.",
};

export default async function Layout({ children }: { children: ReactNode }) {
  const user = (await currentSession())?.user;
  return (
    <html lang="en" className={`${text.variable} ${display.variable}`}>
      <body>
        <header>
          <Link href="/" className="brand">
            <svg viewBox="0 0 34 20" width="34" height="20" aria-hidden="true">
              <path d="M5 6C5 22 29 22 29 6" /><circle cx="5" cy="5" r="4" /><circle cx="29" cy="5" r="4" />
            </svg>
            Support Desk
          </Link>
          {user && (
            <nav>
              {user.role === "owner" ? <Link href="/admin">Dashboard</Link> : (
                <><Link href="/help">Get help</Link><Link href="/tickets">My tickets</Link></>
              )}
              <form action={signOut}><button className="link">Switch from {user.name}</button></form>
            </nav>
          )}
        </header>
        <main>{children}</main>
        <footer>
          Demo. The shop, the app, the customers and the antivirus names are made up. You have your own private copy, which
          is deleted after a day without use. Please don&apos;t enter real details.
        </footer>
      </body>
    </html>
  );
}
