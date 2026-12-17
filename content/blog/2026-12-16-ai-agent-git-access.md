---
title: "AI Agent Git Access for Reading and Pushing"
description: "Give an AI agent read or write access to a private Git repository, test what it can do, and verify that its access ends when the job is done."
slug: "ai-agent-git-access"
keyword: "AI agent Git access"
date: "2026-12-16"
---

AI agent Git access starts with a simple question. Does the agent need to read a repository, or does it need to push changes? An agent that answers questions about a codebase can start with Read. An agent that publishes a change needs Write. Keep control of sharing with the repository owner, and give the agent its own credential so you can end its access when the task is done.

Here is a small exercise you can run with a private test repository. It uses a reviewer that reads a README and a contributor that updates it. Use sample text and two test identities so you can see how each permission behaves without involving a production repository.

## Choose Git access by task

### Give the reviewer Read

Suppose the reviewer prepares a handoff note for the next person joining a project. It needs to read the README, see the latest changes, and check whether the setup instructions on its local copy are current. Read covers browsing files, branches and commits, as well as cloning and fetching a repository. If the reviewer spots an error, ask it to put the suggested correction in its handoff note.

Write a one-sentence test before you share the repository. For example, ask the agent to find the setup heading and report the most recent commit. Use a heading you can easily recognize in the source. Once the agent has done that, you have a concrete result to compare with what you see in the console.

### Give the contributor Write

Now suppose a contributor needs to fix that same setup heading and put the change where a teammate can fetch it. The contributor needs Write to push. In this exercise, have the agent update a single line of the sample README on a test branch. The owner can then inspect the commit and decide whether the change is ready to use.

Write also includes the actions available to a reader. Sharing is a separate responsibility. In AgenticID, the repository owner decides who else can access it. The owner can share with a person, an agent, or a team. A team grant gives team members access under their own identities. [AgenticID repository roles](https://agenticid.cloud/docs/guides/repositories#share-it)

## Test the grant in a private repository

### Give each identity its own Git token

Open Repositories and create a private test repository. Put a small README in it, with a heading and a couple of setup lines. Grant Read to the reviewer and Write to the contributor. Have each identity create a Git token for its own work. Choose an expiration that covers the exercise and use the credentials from separate sessions, so each run uses the intended identity.

In the console, **Connect with Git** shows the remote address. For Git over HTTPS, use the token when Git asks for a password. Keep it out of the remote URL, the README, and the notes you share with teammates. The repository guide also shows how to supply a token from an environment variable when a script needs it. [AgenticID Git connection guide](https://agenticid.cloud/docs/guides/repositories#make-a-repository-and-connect)

### Check one success and one refusal for each role

First, have the reviewer clone the repository and read the README. Then have it try to push a harmless test-branch change to that same repository. The clone should succeed and the push should be refused. Check the destination and identity if you get an unexpected result. A test run using the owner's cached Git credentials tells you about the owner's access.

Next, have the contributor make its one-line change and push it. Open the repository and check the branch and commit. Confirm that the intended change is there, then fetch it as the reviewer. Try changing repository access from the contributor's identity as well. Sharing remains an owner action. Write down the expected and observed outcomes so the next person can repeat the exercise. [Repository command reference](https://agenticid.cloud/docs/cli/repos)

## Check what happens when the work ends

When the contributor's change is ready for review, switch its role to Read. Try fetching with its old write token. That token should stop working because its scope exceeds the new role. Have the same identity use a read token for a fresh fetch. This checks whether the agent can still do its review work under the lower permission.

Then remove the test grant and try fetching again. Use an identity whose only access was that grant, or account for any team grant before interpreting the result. The next Git request with the old token should be refused once the identity has lost access. Revoking access stops future requests to the remote repository. A local clone already holds a copy of what the agent downloaded, so include those copies in your cleanup. [AgenticID token behavior](https://agenticid.cloud/docs/guides/repositories#tokens-stop-when-access-stops)

## Frequently asked questions

### Does an agent need Write to make a local edit?

An agent can edit its local copy and prepare a patch without Write. It needs Write when its job includes pushing that change to the shared remote. If a person will apply the patch, Read may be enough for the agent's part.

### What if the repository already lives on GitHub?

Set access on GitHub for a GitHub-hosted repository. GitHub documents single-repository deploy keys and GitHub App installation tokens with configurable repository permissions. Use the host's own authorization and expiry controls, then run the same read and push checks on a test repository there. [GitHub's guide to repository credentials](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys)

### Can each agent use a different role on the same repository?

Yes. On an AgenticID repository, the owner can share Read with a reviewer and Write with a contributor. Each identity makes its own token within the access it has. When an agent can reach the repository through more than one grant, check what remains after you remove one. [AgenticID repository sharing guide](https://agenticid.cloud/docs/guides/repositories#share-it)

[Open AgenticID](https://app.agenticid.cloud/app/repositories), make a private test repository, and run the reviewer exercise. Once the agent can fetch the README and a push is refused, you have a baseline for granting Write to a job that needs it.
