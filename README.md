# Custom CRM demo

Interactive workflow demo for the **Custom CRM Systems** service by [Pixel AI Solutions](https://pixelaisolutions.com).
It is linked from the Services page next to the overview video.

## What it shows

A CRM built around the client's own process, with two fictional businesses to show that terms, stages, fields and rules are the client's own:
**Cedar Advisory** (Engagements) and **Brightpath Recruitment** (Placements).

- **Pipeline board** with your own stages, and what each record still needs before its next stage
- **Rules (gates)** that block a move that is not ready and say exactly what is missing
- **Workflows** that fire when a record moves forward: tasks, approval requests and notifications, created once and never duplicated
- **Approvals** that only a manager can give, and a **record of every change** (old value to new value), workflow step and blocked attempt
- **Tasks, documents (type-checked), notes** kept with the record
- **AI-assisted summary** (a draft until a person accepts it; it goes out of date if the record changes)
- **Document data extraction**: finds fields in pasted text, flags loose guesses, and applies nothing until a person ticks and confirms
- **Importing existing data**: CSV columns are matched by name, every row is checked, duplicates and problems are held back with reasons
- **Search** across names, fields, notes, documents and history, with a small synonym list and the reason each record matched
- **Connected tools (samples)**: email, calendar, e-signature and billing log to the record's history
- **Brand colour** switcher

Six guided walk-throughs play real actions through the same rules as a click.

## What it is not

Fixed rules on invented data. The "AI-assisted" summary, extraction and search are simple rules (a template, text patterns and a synonym list), not a language model.
There is no server, login, database, or real email, calendar, billing or e-signature connection. Nothing leaves the browser.
A live CRM uses the client's records, stages, rules, tools and brand, and can use a language model for these features with the same review steps.

## Run it

```sh
npm test        # engine tests (Node 20+)
npm start       # http://127.0.0.1:5180  (set PORT to change)
```

No dependencies and no build step. The site is the `public/` folder; `vercel.json` tells Vercel to serve it as plain static files.

## Files

| File | Purpose |
| --- | --- |
| `public/engine.js` | Stages, gates, workflows, approvals, history, summary, extraction, import, search, walk-throughs |
| `public/app.js` | Builds the page with safe DOM calls (typed text is never inserted as HTML) |
| `public/index.html`, `public/styles.css` | The page, in the Pixel AI Solutions style |
| `tests/engine.test.mjs` | Checks gates, workflows, manager-only approvals, history, validation, extraction, import, search and every walk-through |
| `scripts/dev-server.mjs` | Local preview server only |

## AI setup (Gemini, with OpenRouter as fallback)

When a key is set, the AI writes record summaries and reads pasted documents (every field needs a quote and your tick). Without one, the demo runs on its built-in rules.

Set these in Vercel (Project, Settings, Environment Variables), or in a git-ignored `.env.local` for `node scripts/dev-server.mjs`:

- `GEMINI_API_KEY` (optional `GEMINI_MODEL`)
- `OPENROUTER_API_KEY` (optional `OPENROUTER_MODEL`)

`AI_MOCK=1` runs with canned AI answers for testing. Redeploy after changing variables.
