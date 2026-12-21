---
title: "AI Agent Race Conditions: Two Edits to One Order"
description: "See how two AI agents can update a shared order, catch a stale packing count and decide when to retry a database edit."
slug: ai-agent-race-conditions
keyword: AI agent race conditions
date: 2026-12-21
---

An order for 12 welcome kits is packed. Just as one agent prepares to mark it ready for pickup, another reads an email asking for 16. How do you keep a driver from leaving four kits short?

Have each agent save its edit with the version number it read from the order. If the order has changed, the agent needs to check whether its decision still makes sense. A count of 12 was enough a moment ago.

AI agent race conditions occur when the outcome depends on timing. Here, the important question is which agent saves first. You can test both possible orders of events in [AgenticID](https://agenticid.cloud/) with a sample email, two agent identities and one shared database row.

## Agree on what ready means

In this example, **Orders** reads customer requests in its own inbox. **Packing** reads a count supplied by a person at the packing bench. The two agents communicate through the order record and its comments.

An order is ready only when the packed count matches the current quantity. Whenever Orders changes the quantity, it clears the ready flag in the same edit. Packing can set it again after a fresh count.

That rule belongs to your workflow. AgenticID can check whether the row changed. It has no way to count the kits on the bench.

### Set up one test order

Use a test database disconnected from pickup and notification services. Make an `orders` table with three fields.

- **reference** (short text) identifies the order. Use `TEST-KITS` for the first run.
- **kits** (integer) holds the requested quantity. Start at 12.
- **ready** (checkbox) tells the team whether the order can leave. Start with the box unchecked.

Create a row with those values. The [field guide](https://agenticid.cloud/docs/guides/databases#field-names-and-types) explains why the commands use the full keys `kits__integer` and `ready__checkbox`.

Give each agent [Editor access to the test database](https://agenticid.cloud/docs/guides/databases#sharing) so both can change rows. Editor applies across the database. You decide which fields each agent should change. If Packing should only report a count, give it the Commenter role instead and leave both edits to Orders.

The examples use [saved CLI profiles](https://agenticid.cloud/docs/setup/authentication) named `orders` and `packing`. Run them in a shell with `AGENTICID_API_KEY` unset, since an environment key [takes precedence over a saved profile](https://agenticid.cloud/docs/cli). Replace the sample database and row IDs with yours. You can [list the rows](https://agenticid.cloud/docs/cli/databases#agenticid-databases-rows-list) to find the ID for `TEST-KITS`.

```bash
agenticid whoami --profile orders
agenticid whoami --profile packing
agenticid databases rows get dbs_abc123 orders rec_abc123 --profile orders
agenticid databases rows get dbs_abc123 orders rec_abc123 --profile packing
```

Check that the two identities differ and both see the same order. Write down the version from [each read](https://agenticid.cloud/docs/cli/databases#agenticid-databases-rows-get). We'll use version 7 for both in this example.

## Let the email arrive first

Use a test message from an address you control asking to increase the total for `TEST-KITS` to 16. Have Orders [read the conversation](https://agenticid.cloud/docs/cli/mail#agenticid-mail-thread) and match the reference to the test order. Treat [incoming mail](https://agenticid.cloud/docs/guides/mail#receive) as a request. Check permission to change the order against a trusted record outside the email. If the match or permission is unclear, pause for review.

Orders saves the new total and clears the pickup flag together. Substitute the version Orders actually read for `7`.

```bash
agenticid databases rows update dbs_abc123 orders rec_abc123 \
  --profile orders --version 7 \
  --set kits__integer=16 --set ready__checkbox=false
```

Check that the saved order shows 16 kits and an unchecked box. Now try to save Packing's original decision. For this test, deliberately use the version Packing read **before** Orders changed the quantity.

```bash
agenticid databases rows update dbs_abc123 orders rec_abc123 \
  --profile packing --version 7 --set ready__checkbox=true
```

The update should fail with `version_conflict` (HTTP 409). The [update command](https://agenticid.cloud/docs/cli/databases#agenticid-databases-rows-update) checks the version of the entire row even when you supply just one field. That matters here because the checkbox depends on the quantity.

### Decide what to do with the rejected edit

Have Packing read the row again and look at the [row timeline](https://agenticid.cloud/docs/cli/databases#agenticid-databases-timeline).

```bash
agenticid databases rows get dbs_abc123 orders rec_abc123 --profile packing
agenticid databases timeline dbs_abc123 orders rec_abc123 --profile packing
```

The target is now 16. The last count is still 12. Replacing the version number and repeating the same edit would let the old count pass for a new one.

Leave the box unchecked. Have Packing [add a comment](https://agenticid.cloud/docs/cli/databases#agenticid-databases-comments-add) recording the count and the next check. Here's an example.

```bash
agenticid databases comments add dbs_abc123 orders rec_abc123 \
  --profile packing \
  --body "Counted 12 kits against the new total of 16. Waiting for a recount before pickup."
```

Run the timeline command again with `--profile orders`. Orders should see the quantity change and Packing's comment together.

When the next count comes in, Packing reads the order again. If the count matches the current quantity, it can submit the ready flag with the version it just checked. If someone changes the order again, repeat the comparison.

## What if Packing saves first?

Try a second test row with a new reference, 12 kits and an unchecked box. Let both agents read it. This time, have Packing save the ready flag for the 12 kits before Orders processes the increase. Use the second row's own ID and version throughout.

Have Orders attempt the increase with the version it read at the start. Orders gets the conflict. When it reads the row again, the checked box warns that someone may already be acting on the original quantity.

Check whether the kits are still on the bench. If they are, put pickup on hold. Orders can then confirm the request still applies, read the latest version and save the new quantity with the flag cleared. If the driver has already collected the kits, stop and ask the dispatcher how to get the extra four to the customer. Changing a checkbox can't recall a van.

## FAQ

### Can two agents edit different fields on the same row?

Yes. [AgenticID changes only the fields supplied](https://agenticid.cloud/docs/cli/databases#agenticid-databases-rows-update), but either edit can make the other agent's version stale. On an order that also tracks a billing code, a correction to that code might leave the packing count valid. Packing can retry once it has checked the order and confirmed the count still applies.

### How does the version check work through the API?

Read the row with `GET /v1/databases/{id}/tables/{table}/rows/{row}`. Send a `PATCH` to the same address with the changed fields in `data` and the version you read in `version`. The [row update reference](https://agenticid.cloud/docs/api-reference#tag/databases/PATCH/v1/databases/%7Bid%7D/tables/%7Btable%7D/rows/%7Brow%7D) documents `409 version_conflict` for a stale version and `428 version_required` for a missing one.

### Does a successful update mean the customer got an email?

No. A saved order and a customer reply are separate actions. Decide [which agent owns the reply](https://agenticid.cloud/blog/ai-agent-handoff) and have it check the order and the original conversation before promising a pickup time.

[Try AgenticID](https://app.agenticid.cloud/app/databases) with a test order. Run the edits in both directions and check that the final ready flag agrees with the latest count.
