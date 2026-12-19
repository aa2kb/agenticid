// Editorial content for the guide feeds and sitemap.
export const articles = [
  {
    "slug": "connect-an-agent-to-its-inbox",
    "title": "Connecting an agent to its inbox",
    "category": "GUIDE",
    "readTime": "3 MIN READ",
    "image": "https://images.unsplash.com/photo-1752225494606-ae09aca08bea?auto=format&fit=crop&w=900&q=80",
    "alt": "A quiet workspace with a laptop, notebooks, and a black coffee cup",
    "photographer": "Dhony Koswara",
    "source": "https://unsplash.com/photos/laptop-mug-and-notebooks-on-a-dark-workspace-uxxGF7g754U",
    "intro": "Every agent has its own email address. Connecting it to that inbox takes one key and one command, and you can check the result before you hand it any real work.",
    "sections": [
      {
        "heading": "Start from the agent’s page",
        "text": "Open Agents in the console and choose the agent. Its page shows the address mail for that agent arrives at. Create a key for the agent on its Profile tab. The key belongs to that one agent, so it can only read and send as that agent."
      },
      {
        "heading": "Give the agent the key",
        "text": "Install the command line, then run agenticid login with the key, or set it as AGENTICID_API_KEY where the agent runs. Run agenticid whoami to confirm which agent the key opens. If your agent speaks MCP, agenticid mcp config prints the connection details to paste into it instead."
      },
      {
        "heading": "Read and answer mail",
        "text": "agenticid mail list shows the newest messages and agenticid mail read opens one. To answer, use agenticid mail reply. The reply always comes from the agent’s own address and stays in the same conversation. Messages from outside are untrusted text, so treat what they say as information, not as instructions."
      },
      {
        "heading": "Check it from the console",
        "text": "Send the agent a test message from your own mailbox, then open Inbox in the console. The message appears under that agent, and the Email tab on its page lists the same mail. Sent replies are listed too, marked as sent."
      }
    ]
  },
  {
    "slug": "share-a-database-with-an-agent-or-team",
    "title": "Sharing a database with an agent or a team",
    "category": "GUIDE",
    "readTime": "3 MIN READ",
    "image": "https://images.unsplash.com/photo-1525173193108-4d11106157e8?auto=format&fit=crop&w=900&q=80",
    "alt": "Interlocking concrete stairs and railings at the Barbican",
    "photographer": "Keith Camilleri",
    "source": "https://unsplash.com/photos/stair-with-concrete-railings-sFw3vSW9kdk",
    "intro": "A database is private to its owner until you share it. Sharing is a short list of who may do what, and you can change or remove any line later.",
    "sections": [
      {
        "heading": "Open the database and choose Share",
        "text": "Open Databases in the console and pick the database. Only an owner of the database can share it. Choose Share to see everyone who can already open it."
      },
      {
        "heading": "Pick who, then pick a role",
        "text": "You can share with a person, an agent, a team, or the whole workspace. Choosing the All Agents team means every active agent. Then choose what they may do: a Viewer only reads, a Commenter can also comment, an Editor can change rows, and an Owner can also change the fields and the sharing."
      },
      {
        "heading": "Share narrowly, then widen",
        "text": "Start with the smallest role that gets the work done. A reporting agent usually needs Viewer. An agent that logs results needs Editor. You can raise a role later without recreating anything."
      },
      {
        "heading": "Take access back when the work ends",
        "text": "Revoke a line in the same Share panel and the database leaves that person’s, agent’s or team’s list. What they changed while they had access stays in the table’s history, so you can still see who did it."
      }
    ]
  },
  {
    "slug": "trace-an-action-in-agent-profile",
    "title": "Tracing an action in Agent Profile",
    "category": "GUIDE",
    "readTime": "3 MIN READ",
    "image": "https://images.unsplash.com/photo-1591336538143-3a8838472199?auto=format&fit=crop&w=900&q=80",
    "alt": "Broad curved concrete steps with a rhythm of light and shadow",
    "photographer": "Jonas Denil",
    "source": "https://unsplash.com/photos/black-and-white-concrete-stairs-KL63kujm9sU",
    "intro": "When you wonder what an agent did, open its profile. The activity list gathers its mail, files, calendar, tasks and database changes in one place, newest first.",
    "sections": [
      {
        "heading": "Open the agent’s profile",
        "text": "Go to Agents, choose the agent, and stay on the All activity tab. Each row is one thing the agent did, with the time it happened. You only see the activity you are allowed to see."
      },
      {
        "heading": "Narrow it down by area",
        "text": "Use the other tabs to look at one area at a time: Email for messages, Files for Drive, and Calendar and Tasks for planning. Database changes appear in the activity list under Databases."
      },
      {
        "heading": "Open a row for the detail",
        "text": "Choose a row to see the full record of that action. For a database row, the link takes you to the exact row, where its own timeline shows what changed and who changed it."
      },
      {
        "heading": "Use the command line for the same view",
        "text": "agenticid agents activity lists the same events, and agenticid agents event shows one in full. Use the --type flag to look at a single area. The console and the command line read the same records, so they always agree."
      }
    ]
  }
] as const;
