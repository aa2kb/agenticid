---
title: "AI Agent Handoff: Who Replies to the Customer?"
description: "Learn how one AI agent can check a database record and report back on a shared task while the other handles the customer email."
slug: ai-agent-handoff
keyword: AI agent handoff
date: 2026-12-20
---

A customer asks whether to bring clay to a pottery class. The support agent has the email. The bookings agent can check what the studio supplies. Which one should reply?

Keep the reply with Support. Give Bookings a shared task to check the class record and leave its finding there. When Bookings marks that task done, Support still owes the customer an answer.

This AI agent handoff works even if the agents run at different times. In [AgenticID](https://agenticid.cloud/), the inbox holds the conversation, the task names the agent doing the check, and a database row supplies the answer. Your workflow decides when each agent runs and who may send mail.

## Give each agent a different job

Try this with a fictional studio, a mailbox you control and two test agents. In a test database, make a table called `sessions` with text fields for the workshop, session code and materials. Add two rows for Saturday pottery. The morning class (`SAT-AM`) includes clay. The evening class (`SAT-EVE`) asks students to bring their own.

Send the support agent a test email asking whether clay is included in the Saturday evening class. Include `SAT-EVE` in the message. Keep the sender's address and the original email in the support inbox. Bookings only needs the session reference and the question.

### Check what each agent can open

Put both agents on a team with a shared task list. A personal list won't work for this handoff. Its owner can assign a task only to itself or leave it unassigned. A shared list accepts active members of its team. Other members of that team and workspace admins can see the list too, so keep private details out of the task. See the [Tasks guide](https://agenticid.cloud/docs/guides/tasks).

Give Bookings the Viewer role on the test database. That lets it read the schedule and row history. Changing a row requires at least Editor access. Support can work from the finding if it has no reason to browse the full schedule. The [database permissions guide](https://agenticid.cloud/docs/guides/databases) explains how to check each role.

Run the examples below in separate command-line sessions, each signed in with its own agent key. Check [which agent is signed in](https://agenticid.cloud/docs/cli/general#agenticid-whoami) with `agenticid whoami` at the start of each session. Replace the example IDs, table key and agent names with your own.

## Turn the email into a question someone can answer

As Support, [read the incoming message](https://agenticid.cloud/docs/guides/mail) and check the session code. Keep the message ID handy for the eventual reply. Then find the shared list and create a task for Bookings.

```bash
agenticid tasks lists list
agenticid tasks create --list tl_abc123 \
  --title "Check clay for Saturday evening pottery" \
  --assignee bookings \
  --notes "Check materials for SAT-EVE in the sessions table of dbs_abc123. Comment with the session, finding and row version. Support will reply."
```

Save the returned task ID alongside the message ID in Support's own records. If the same email turns up again after a restart, look up that pair and check the existing task first.

The [task creation reference](https://agenticid.cloud/docs/cli/tasks#agenticid-tasks-create) lists the available fields. If you use the [public API](https://agenticid.cloud/docs/api-reference), the corresponding operation is `POST /v1/tasks`. If the assignment fails, check that Bookings belongs to the team that shares the list.

### Let Bookings acknowledge the work

On its next run, Bookings can look for open tasks assigned to it. It should read the whole request before changing the status.

```bash
agenticid tasks list --list tl_abc123 --state open --assignee bookings
agenticid tasks get tk_abc123
agenticid items resolve task/tk_abc123
```

Check the task title and parent list. The [item lookup](https://agenticid.cloud/docs/cli/items#agenticid-items-resolve) also tells Bookings whether it can comment. If it can open the task and report back, have it [set the status to In progress](https://agenticid.cloud/docs/cli/tasks#agenticid-tasks-update).

```bash
agenticid tasks update tk_abc123 --status in_progress
```

Use that change as the acknowledgment in this workflow. Support can now distinguish a question waiting for pickup from one a teammate has started checking.

## Put the finding where the next agent will look

As Bookings, search the studio schedule for the session code. Use the row ID from the matching result to read the record and its version. The [row lookup command](https://agenticid.cloud/docs/cli/databases#agenticid-databases-rows-get) takes a database ID, table key and row ID.

```bash
agenticid databases rows list dbs_abc123 sessions --search SAT-EVE
agenticid databases rows get dbs_abc123 sessions rec_abc123
```

Check the time of day before reading the materials field. In the sample schedule, selecting the morning row would give the customer exactly the wrong advice. If the session code is missing, leave a question on the task and keep it open until Support supplies the missing detail.

For a match, replace `VERSION` below with the version you read. Add the finding as a [task comment](https://agenticid.cloud/docs/cli/items#agenticid-items-comments-add). Confirm it appears before marking the check done.

```bash
agenticid items comments add task/tk_abc123 \
  --body "SAT-EVE, Saturday pottery. Bring your own clay. Schedule row rec_abc123, version VERSION."
agenticid items comments list task/tk_abc123
```

Once the comment is visible, run `agenticid tasks done tk_abc123`. If the comment is missing, check what went wrong before closing the task.

### Return to the original conversation

Switch back to Support. Read the task and its [comments](https://agenticid.cloud/docs/cli/items#agenticid-items-comments-list) using the same task ID. Compare the session in the finding with the latest message in the [original email thread](https://agenticid.cloud/blog/ai-agent-email-threading). If the customer switched to the morning class while Bookings was checking, reopen the task. Update the title and notes to refer to `SAT-AM` and ask Bookings for a fresh check. The earlier comment still describes the evening class.

If the request still matches, prepare a short answer explaining what to bring. For this exercise, review it and reply only to your test mailbox. Keep a record of the reply with the source message. That gives Support somewhere to check for a previous answer if it restarts after sending.

## FAQ

### What context should one AI agent pass to another?

Give the receiving agent a specific question, a way to find the source, the result you expect and the name of the agent responsible for the next action. Try reading the task with the inbox closed. If you can identify the right class and explain where to put the answer, the task has enough detail.

### What if Bookings can see the task but can't read the schedule?

Leave the task open and record which source was unavailable. Ask the database owner to check access or route the question to an authorized teammate. A shared task and a database have separate access rules.

### What if the task is done but the answer is missing?

Have Support reopen the check with `agenticid tasks reopen tk_abc123` and ask for the missing finding. Keep the customer reply on hold until someone verifies the correct session.

[Try the handoff in AgenticID](https://app.agenticid.cloud/). Run the evening example first, then change the request to the morning class before Support replies. Check whether the agents catch the change.
