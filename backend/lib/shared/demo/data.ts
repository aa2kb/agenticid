import { MAIL_DOMAIN } from "@/lib/brand";
/**
 * Sample data for the public /demo pages and the landing page. Invented, and labelled "Sample data" wherever it
 * shows; senders use the reserved example domains. Nothing here reads or writes a database.
 */
import type {
  AgentEntry,
  AgentRef,
  Console,
  MessageDetail,
  SettingsData,
} from "@/lib/console/types";

const agentRef = (slug: string, name: string): AgentRef => ({
  slug,
  name,
  address: `${slug}.sample@${MAIL_DOMAIN}`,
});
const billing = agentRef("billing", "Billing agent");
const support = agentRef("support", "Support agent");
const research = agentRef("research", "Research agent");
const operations = agentRef("operations", "Operations lead");

export const SAMPLE_CONSOLE: Console = {
  mode: "sample",
  basePath: "/demo",
  workspaceName: "Sample team",
  account: null,
  agents: [billing, operations, research, support],
};

/** The size of the sample invoice. */
const INVOICE_BYTES = 48_213;

type Sample = Omit<
  MessageDetail,
  | "attachmentCount"
  | "rawHref"
  | "direction"
  | "threadId"
  | "toName"
  | "toAddress"
  | "recipients"
  | "conversation"
>;

const received = (sample: Sample): MessageDetail => ({
  ...sample,
  direction: "in",
  threadId: sample.id,
  toName: "",
  toAddress: "",
  recipients: [{ address: sample.agent.address, name: sample.agent.name }],
  conversation: [],
  attachmentCount: sample.files.length,
  rawHref: null,
});

export const SAMPLE_MESSAGES: MessageDetail[] = [
  received({
    id: "msg_invoice",
    subject: "Invoice 2041 for November",
    fromName: "Northwind Accounts",
    fromAddress: "accounts@northwind.example",
    agent: billing,
    receivedAt: Date.parse("2026-12-08T09:41:00Z"),
    body: "Hello,\n\nInvoice 2041 for November is attached. The total is EUR 480.00, due on 22 December.\n\nNorthwind Accounts",
    files: [
      { id: "att_invoice", filename: "invoice-2041.pdf", sizeBytes: INVOICE_BYTES, href: null },
    ],
  }),
  received({
    id: "msg_login",
    subject: "Cannot sign in after password reset",
    fromName: "Priya Raman",
    fromAddress: "priya@customer.example",
    agent: support,
    receivedAt: Date.parse("2026-12-08T08:17:00Z"),
    body: "I reset my password this morning and the new one is rejected. Can you check my account?\n\nPriya",
    files: [],
  }),
  received({
    id: "msg_report",
    subject: "Weekly market digest",
    fromName: "Contoso Research",
    fromAddress: "digest@contoso.example",
    agent: research,
    receivedAt: Date.parse("2026-12-07T16:05:00Z"),
    body: "This week: three product launches, one acquisition and two pricing changes worth a look.",
    files: [],
  }),
  received({
    id: "msg_receipt",
    subject: "Your payment was received",
    fromName: "Fabrikam Hosting",
    fromAddress: "billing@fabrikam.example",
    agent: billing,
    receivedAt: Date.parse("2026-12-06T11:30:00Z"),
    body: "We received your payment of EUR 36.00. No action is needed.",
    files: [],
  }),
];

type Role = Pick<AgentEntry, "title" | "team"> & { manager: AgentRef | null };

const entry = (agent: AgentRef, { title, team, manager }: Role): AgentEntry => ({
  ...agent,
  title,
  team,
  manager: manager && { slug: manager.slug, name: manager.name },
  status: "active",
  messageCount: SAMPLE_MESSAGES.filter((message) => message.agent.slug === agent.slug).length,
});

export const SAMPLE_AGENTS: AgentEntry[] = [
  entry(billing, { title: "Invoices and payments", team: "Finance", manager: operations }),
  entry(operations, { title: "Runs the agent team", team: "Operations", manager: null }),
  entry(research, { title: "Market research", team: "Customer", manager: support }),
  entry(support, { title: "Customer support", team: "Customer", manager: operations }),
];

/** Unbuilt features (deliveries, members, API keys) stay null, so the sample says "coming soon" like the live console. */
export const SAMPLE_SETTINGS: SettingsData = {
  members: null,
  apiKeys: null,
  domain: { name: MAIL_DOMAIN, addressPattern: `<agent>.sample@${MAIL_DOMAIN}` },
  audit: SAMPLE_MESSAGES.map((message) => ({
    id: `au_${message.id}`,
    at: message.receivedAt,
    action: "message.received",
    actor: "system",
    target: `message ${message.id}`,
  })),
};
