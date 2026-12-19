---
title: "AI Agent Email Threading: Match Replies to Cases"
description: "Use AI agent email threading to match replies to the right case, test identical subjects, and review late replies before changing a record."
slug: "ai-agent-email-threading"
keyword: "AI agent email threading"
date: "2026-12-18"
---

A support agent asks two customers for a delivery date. Both messages have the subject “Delivery update.” One customer confirms Friday, while the other asks to delay until Monday. If the workflow matches replies by subject, it has two plausible records and no reliable way to pick one. AI agent email threading helps the workflow find the conversation each person actually answered. The case record then tells it whether that answer can still change the delivery plan.

This example uses invented cases and addresses. Run it with mailboxes and sample records you control before connecting any live workflow. If you need to set up a test inbox first, start with the [AgenticID email round-trip walkthrough](https://agenticid.cloud/blog/ai-agent-email-inbox).

## Give the conversation and the case their own identifiers

### Follow the reply back to the original message

The Internet Message Format defines `Message-ID` as a message identifier. A reply can use `In-Reply-To` to identify its parent message and `References` to carry earlier message identifiers from the conversation. These fields explain how messages are related even when the subject offers little help. Headers may be missing, and different mailbox products expose them in different ways. With AgenticID, you can inspect the conversation using the thread commands in the mail CLI. [Internet Message Format, section 3.6.4](https://www.rfc-editor.org/rfc/rfc5322#section-3.6.4) · [AgenticID mail commands](https://agenticid.cloud/docs/cli/mail)

Use the agent identity and its mailbox thread ID together when you record where a conversation belongs. Keep the individual message ID when you need to point to the exact reply that prompted a change. For example, your case notes might show that the billing agent received a date confirmation in a specific thread, then link that inbound message to the case update. This gives a reviewer a short path from the decision to the original wording.

### Check the current state of the case

A person can answer last month's email after a replacement shipment has already left. The reply is still part of the original thread, while the current case may already be closed. Before changing a date or task, read the linked case and confirm that its status allows the proposed update. If the thread is linked to a closed case, keep the reply available for review and leave the case state as it is until the owner decides what to do.

Apply the same check when a person mentions a different order in the body of an old thread. The thread shows which conversation they opened. A new order reference gives the workflow a reason to pause and verify which case the person means.

## Run three checks with your test inbox

Use separate sample cases and a mailbox you control. If your integration can automatically change dates or send replies, run these checks against test records with automatic follow-up disabled until you see the routing results. [AgenticID mail guide](https://agenticid.cloud/docs/guides/mail)

### Start two conversations with the same subject

Create two sample delivery cases. Send one new email for each from the same agent to the same test mailbox, both titled “Delivery update.” Give the requests different details in the message body so you can tell them apart. Reply to the second message first, then to the first message. Opening the original messages explicitly helps you control which conversation you answer.

Use the following commands while signed in as your test agent. Replace `<thread-id>` and `<message-id>` with IDs from your test inbox. The first command lists conversations. The second reads the selected conversation from oldest message to newest, and the third reads one message. [Mail CLI reference](https://agenticid.cloud/docs/cli/mail)

```bash
agenticid mail threads --limit 10
agenticid mail thread <thread-id>
agenticid mail read <message-id>
```

Inspect both conversations and compare the inbound responses with the case records. Each record should contain the date from its own reply even though the subjects and correspondents are identical. If a reply arrives with no clear match, record it for review before any date changes. In the public API, the corresponding reads are `GET /v1/me/threads`, `GET /v1/me/threads/{id}` and `GET /v1/me/messages/{id}`. [AgenticID API reference](https://agenticid.cloud/docs/api-reference)

### Reply to a case you have already closed

Close one sample case and reply to its original email with a different date. Check that the inbound message still has a record and that the closed case keeps its existing date. A useful review entry shows the case, the thread, the wording that prompted the check and the current case status. The reviewer can decide whether the new message warrants reopening the case or starting another one.

### Process the same reply a second time

If your workflow reads the inbox on a schedule or retries processing, feed the same sample message through it again. Expect one case update and one follow-up at most. A durable processing record keyed by the inbox identity and message ID can help your workflow recognise a repeat across restarts. If you send a confirmation, check separately that a retry has not produced a second outbound message. AgenticID's mail CLI uses `agenticid mail reply <message-id>` to answer inside the selected conversation. Review the recipients before deciding whether to add `--all`. [Reply command](https://agenticid.cloud/docs/cli/mail#agenticid-mail-reply)

## Frequently asked questions

### Can I match on the subject if it includes a case number?

A case number is a useful clue and makes manual review easier. If a message is forwarded, begins a new conversation, or mentions multiple cases, verify the case match before the workflow changes it. Include an explicit review outcome so these messages have a clear destination.

### Should a thread ID be the primary key for a case?

Keep your own case identifier. A case can have several conversations, such as one with the customer and another with a supplier. Store each authorised inbox and thread reference alongside the case so each conversation can be inspected on its own.

### Does a matching thread mean the sender can approve a change?

Thread membership shows the relationship between messages. Approval depends on your workflow's rules for who can approve the action. Check that rule separately before changing a record or sending a confirmation.

[Try AgenticID](https://app.agenticid.cloud/) with a test agent and two sample cases. Send the identical-subject messages, answer them in reverse order, and compare the resulting conversation and case records before enabling automated updates.
