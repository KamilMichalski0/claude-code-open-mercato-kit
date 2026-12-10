---
name: business-rules-example
description: Use when code, a test or an agent touches deals, pipeline stages, follow-ups or reminder tasks in this Open Mercato app - an example of how to hand an agent the business rules it cannot read from the code. Replace the rules with your own.
---

# Business rules (example)

An example skill. The code says how the app works; this says what the business expects. Keep each rule short, say why it exists, and remove the ones that do not apply to you.

## Pipeline stages

| Stage | Means | Deal fields |
| --- | --- | --- |
| New | A lead arrived, nobody has answered yet | status `open` |
| Contact | The client got questions or a first reply | status `open` |
| Offer | The client got a price or an offer | `valueAmount` set to what the client decides on first |
| Won | The client said yes | status `win`, probability 100 |
| Lost | The client said no, or stopped answering | status `lost`, probability 0 |

Close a deal by moving it to the Won or Lost stage, never by changing the status alone.

## Follow-ups

- An offer gets a reminder on the seventh day after it was sent; a weekend moves it to Monday; an offer that expires sooner brings it forward.
- A reminder is a task on the deal with a stable `sourceKey`, for example `<deal id>:offer-<date>:followup-7d`, so a repeated call returns `duplicate`.

## Silent clients

At most three unanswered contacts (the offer, one reminder, one call). Any reply, even "not now", resets the count. Seven days after the last attempt without a reply, propose closing the deal as lost; a person confirms.
