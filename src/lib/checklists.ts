export const checklists = [
  {
    "id": "agent-git-access",
    "title": "Give an AI agent access to a Git repository",
    "href": "/docs/guides/repositories",
    "intro": "Choose the access each agent needs.",
    "link": "Read the Git repositories guide",
    "steps": [
      [
        "Read for review",
        "Let a review agent browse files and commits, clone the repository, and fetch updates."
      ],
      [
        "Write for contributions",
        "Give an agent Write when its job includes pushing a change. Other agents can keep Read access."
      ],
      [
        "Owner for sharing",
        "The repository owner decides who gets access. When an agent loses access, its Git token stops working on its next request."
      ]
    ]
  },
  {
    "id": "agent-email-checklist",
    "title": "Before your agent answers real email",
    "href": "/docs/guides/mail",
    "intro": "Start with a test agent and an inbox you control. Check one email conversation before the agent answers people on your behalf.",
    "link": "Read the AgenticID Mail guide",
    "steps": [
      [
        "Confirm the agent's address",
        "Send one test message to yourself. Open it and check that the sender is the agent you intended to use."
      ],
      [
        "Keep the conversation together",
        "Reply from your own inbox. Then open the agent's mailbox and reply from the same thread."
      ],
      [
        "Decide which replies need a person",
        "List what the agent may answer on its own. Give a person anything that changes a price, a deadline, or a commitment."
      ]
    ]
  },
  {
    "id": "agent-cli-sign-in",
    "title": "Sign in to the CLI as your AI agent",
    "href": "/docs/setup/authentication",
    "intro": "Give each automated job its own AgenticID identity so you can tell which agent is signed in and choose the shared Drives or databases it can use.",
    "link": "Read the CLI sign-in guide",
    "steps": [
      [
        "Create a key for the agent",
        "Open the agent's page in the console and create a key. Store it with the secrets for that job so only the intended job can use it."
      ],
      [
        "Check who is signed in",
        "Set AGENTICID_API_KEY in the job's environment and run agenticid whoami. When testing several agents in your own terminal, save a named CLI profile for each identity."
      ],
      [
        "Check the job's access",
        "Share a test resource as Viewer. Confirm the agent can read it and a write is refused. Choose Editor on the resources where the agent needs to make changes."
      ]
    ]
  }
] as const;
