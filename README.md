# Support Desk

![The start page: five complaints on a switchboard, all plugged into one antivirus](docs/start-page.png)

A support desk for someone who sells software on their own. Customers search the guides or open a ticket. The owner sees
what needs doing, and which separate-looking reports have something in common.

In the sample data, five customers report five different problems. All five use the same antivirus, and none are solved.
The dashboard puts that at the top.

Everything in it is made up. It is a demo: you pick an account and there are no passwords.
Each visitor gets a private copy of the data, deleted after a day without use.

Built by Samuel Bostock with Claude Code.

## Run it

Needs Node 24.

```
npm install
npm run dev
```

Open http://localhost:3210. The database runs inside the app and resets when it restarts. `.env.example` lists the settings.

## How it works

- **Next.js, React and TypeScript**, with Postgres running in-process through PGlite.
- **Visitors and customers are separated by the database.** Queries run as a Postgres role with row-level security, so a page that
  forgets to filter still can't show another customer's ticket, or another visitor's copy.
- **Repeat problems are counted, not guessed.** It is one SQL query, so it is exact and easy to check.
- **AI chat is optional and off by default.** With it off, the help box is a keyword search over the guides. With it on,
  Claude answers from the guides and can use one tool, which opens a ticket for the signed-in customer. It can't read tickets.

## Turn on AI chat

This costs money on your own Claude API account.

```
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Then set `LIVE_CHAT=on`. `LIVE_CHAT_DAILY_LIMIT` caps messages per day across everyone. The default model is Claude
Opus 5.6, which needs 30-day data retention; `SUPPORT_MODEL` changes it.

## Tests

```
npm test
```

They cover customer separation, forged sessions, ticket limits, repeat problems, guide search and the chat. The chat tests
use a stand-in for the API. **The chat has not been run against the real API yet.**

## Not included

Real sign-in, email, file uploads and payments.
