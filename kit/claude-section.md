
## Business rules

Rules this app has learned the hard way. Each one comes from a real incident; keep the date and the reason so nobody deletes it as noise. Replace the examples with your own.

- Deal `status` values are `open`, `win` and `lost`. Never write `won` or `loose`: the core reads them as aliases, but reports and filters do not.
- Closing a deal moves it to the won or lost pipeline stage together with the status, and sets `probability` to 100 or 0. A status-only change leaves the deal in its old column.
- Top-level inputs of AI tool schemas use `.optional()` with the default applied in the handler, never `.default()`: the MCP server turns `.default()` into a required field.
- Anything an agent, a retry or a scheduled job can run twice carries a stable key (for tasks: `sourceKey`) and treats a repeat as a duplicate.
- Never read `.env` files; ask the person for the value you need. Never deploy or apply migrations without the person's OK (the hooks in `.claude/hooks/` enforce this).

### Same mistake twice

When the same kind of mistake happens a second time, do not only fix it: add a rule here (or in a skill), and a case in `evals/cases/` that fails without the rule.
