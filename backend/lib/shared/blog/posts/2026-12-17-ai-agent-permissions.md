---
title: "AI Agent Permissions: One Key per Agent"
description: "Set AI agent permissions with separate CLI keys, choose resource roles, and check what a billing agent can read, edit, and access."
slug: "ai-agent-permissions"
keyword: "AI agent permissions"
date: "2026-12-17"
---

A billing agent needs to read invoices and update a status record. A support agent needs to read customer messages and reply from its own address. Give each agent its own key, then grant access to the resources its job requires. If the billing job ends, you can remove its access while the support agent carries on. This guide walks through that setup with AgenticID and shows what to check before you use real data.

## Start with what the agent needs to do

### Write down the permitted actions

Say you want a billing agent to reconcile invoices. Its job is to open invoices in a shared Finance Drive and record the outcome in an invoice database. Give it Viewer access to the drive so it can read the source files. Give it Editor access to the database so it can update a row. If its job is to leave a note for a person who updates the status, use Commenter on the database instead. If it only summarizes rows for a report, Viewer is enough.

Write the boundary as an example someone else can test. “Billing can open the sample invoice and mark the sample row paid. Billing cannot upload to the Finance Drive or open the private support files.” This is easier to check than a broad direction like “Billing should only do finance work.” Give the support agent a separate checklist that starts with its own inbox and any resources it needs to answer messages. [AgenticID Drive roles](https://agenticid.cloud/docs/guides/drive) · [AgenticID database roles](https://agenticid.cloud/docs/guides/databases)

## Give each agent a separate CLI key

### Confirm which agent is signed in

An admin creates a key from the agent's page in the console. AgenticID shows the key once at creation. Give the billing job access to the billing key through its secret store, where the job can read it at runtime. The same command-line tool, `agenticid`, works for both agents. The key supplied to the tool identifies the agent.

For a person testing from a terminal, use the hidden prompt to save a named profile and check who is signed in.

```sh
agenticid login --profile billing
agenticid whoami --profile billing
```

For an automated job, set `AGENTICID_API_KEY` in that job's environment and run `agenticid whoami` as a setup check. Keep keys out of source files, prompts and logs. An environment key takes precedence over the saved profile. If a laptop already has that variable set, open a clean shell before testing the saved Billing profile. Check what the command reports before you test a resource. [AgenticID sign-in and keys](https://agenticid.cloud/docs/setup/authentication) · [CLI reference](https://agenticid.cloud/docs/cli)

### Keep provisioning in a separate operator profile

AgenticID documents two levels of agent key access. A standard key can act as the agent for its own mail and files, and shared resources follow their permission rules. A manager key adds operations such as creating and deactivating agents and managing their keys. Use a separate operator profile for those administration tasks. The process that reads invoices only needs the billing key.

The distinction matters when a job stops working. If Billing suddenly cannot read Finance Drive, check its identity and the drive grant first. Switching the job to an operator profile would make it harder to tell whether the billing setup is correct. Keeping a separate credential for the work also gives the operator a clear starting point when it needs replacing. [AgenticID key permissions](https://agenticid.cloud/docs/setup/authentication#permissions) · [OWASP AI Exchange guidance](https://owaspai.org/docs/1_general_controls/)

## Check access with sample data

### Run an allowed action and an action outside the role

Make a sample drive and a database with synthetic invoices. Give Billing the same roles you intend to use at work. From the billing profile, open a sample invoice and edit the status on a sample row. Compare the updated row in the console with what the command returned. Next, use the same profile to try uploading a dummy file to the Viewer drive. The write should be refused. Confirm the drive still contains only the files you started with.

Add one more check with a sample resource that belongs to Support and has no grant to Billing. Try opening it with Billing's key. For a database, AgenticID documents a 404 response when the caller has no role, the same response as a missing database. Keep the test database identifier in the operator's notes so a typo cannot pass for a successful denial. [AgenticID database access checks](https://agenticid.cloud/docs/guides/databases)

### Take access away and repeat the check

Remove Billing's test database grant when the example job is over. Repeat a read with the same identity. If the read still works, review grants through teams or the workspace. AgenticID uses the highest role the caller receives from its database grants. One broad grant can keep the door open after an individual grant is removed.

If you need to end use of a credential itself, revoke the key. Removing a resource grant changes access to that resource. Revoking a key stops that credential from authenticating. Check the outcome you intended and handle any files the job copied separately. [Database grants](https://agenticid.cloud/docs/guides/databases) · [Agent key lifecycle](https://agenticid.cloud/docs/setup/authentication)

## Frequently asked questions

### Does each agent need its own CLI?

Use the same CLI for every agent. Give each agent its own key, and use named profiles when one operator needs to switch among identities. A named profile is a way to choose a saved credential. The credential and the resource grants determine access.

### Can two agents have different roles on one database?

Yes. You can give one agent Viewer and another Editor on the same database. Review any team or workspace grants when checking their effective roles.

### What if a CLI key is lost?

AgenticID displays the key only when it is created. Revoke the lost key and create a replacement, then update the job's secret store and check its identity again.

If you have an invitation, [open AgenticID](https://app.agenticid.cloud/) and try this with one test agent, a sample drive and a sample database. If you are joining the launch, [request access](https://app.agenticid.cloud/request-access).
