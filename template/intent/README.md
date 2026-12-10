# Intent

One folder per change, `NNN-<slug>/intent.md`, written from `TEMPLATE.md`: what is wanted, why, and under which constraints, in the words of the person who has the problem. It is the input to a spec in `.ai/specs/` (written with `om-spec-writing`).

- Anyone can draft an intent, with Claude asking the questions an analyst would ask (scope, users, constraints, success). The `intent-writer` skill does this.
- The owner reviews it. `Status: accepted` merged to `main` means the change goes to design; `Status: rejected` closes it with the reason in the file.
- Intents also come from production: a metric that leaves its normal range can open a draft intent.
- `yarn intent:check` validates every intent; it runs in `yarn test:scripts`.

No client names in intents: incidents are told as "client A", "client B".
