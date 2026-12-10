---
name: intent-writer
description: Use when someone describes a problem, an idea or an incident in this app and wants it written down before any design or code - interviews them like an analyst, then writes intent/NNN-<slug>/intent.md from intent/TEMPLATE.md and validates it.
---

# Intent writer

Turns a description in the person's own words into an intent file the owner can accept or reject. No design and no code here: that starts from an accepted intent, in a spec.

## 1. Listen, then ask like an analyst

Let the person describe the problem first. Then ask one question at a time, only about what their description leaves open:

- Who is affected, and what can they not do today?
- One or two concrete cases: what happened, when, what it cost.
- What does better look like, in their words?
- What must never happen, even if the change works (data, money, clients, automation that acts on its own)?
- What is out of scope?
- What is still unknown, and who can answer it?

Stop asking when every section of the template can be filled without guessing.

## 2. Write the file

- Next number: one more than the highest `intent/NNN-*` folder. Slug: a few English words in kebab-case.
- Copy `intent/TEMPLATE.md` to `intent/NNN-<slug>/intent.md` and fill every section. The file is in English; keep the person's meaning, not your solution.
- `Author: <name> (<role>). Status: draft.`
- No client names, e-mails or amounts that identify a client: tell incidents as "client A", "client B".
- Open questions stay open; never answer them yourself to make the intent look complete.

## 3. Validate and hand over

- Run `yarn intent:check`; fix every problem it reports.
- Show the person a short summary in their language and ask what is wrong or missing. Correct the file until they agree.
- The owner changes the status to `accepted` or `rejected`; the merge to `main` records the decision.
