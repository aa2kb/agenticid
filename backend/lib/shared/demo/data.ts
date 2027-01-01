import { MAIL_DOMAIN } from "@/lib/brand";
import { BUSIEST_LIMIT, dailySeries, dayOf } from "@/lib/console/stats";
/**
 * Sample data for the public /demo pages and the landing page. Invented, and labelled "Sample data" wherever it
 * shows; senders use the reserved example domains. Nothing here reads or writes a database.
 */
import type {
  AgentEntry,
  AgentRef,
  Console,
  HomeData,
  InboxData,
  ManagerRef,
  MessageDetail,
  SettingsData,
} from "@/lib/console/types";

const agent = (slug: string, name: string): AgentRef => ({
  slug,
  name,
  address: `${slug}.sample@${MAIL_DOMAIN}`,
});
const billing = agent("billing", "Billing agent");
const support = agent("support", "Support agent");
const research = agent("research", "Research agent");
const operations = agent("operations", "Operations lead");

export const SAMPLE_CONSOLE: Console = {
  mode: "sample",
  basePath: "/demo",
  workspaceName: "Sample team",
  account: null,
  agents: [billing, operations, research, support],
};

const at = (day: number, hour: number, minute: number) => Date.UTC(2026, 11, day, hour, minute);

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

const message = (m: Sample): MessageDetail => ({
  ...m,
  direction: "in",
  threadId: m.id,
  toName: "",
  toAddress: "",
  recipients: [{ address: m.agent.address, name: m.agent.name }],
  conversation: [],
  attachmentCount: m.files.length,
  rawHref: null,
});

export const SAMPLE_MESSAGES: MessageDetail[] = [
  message({
    id: "msg_invoice",
    subject: "Invoice 2041 for November",
    fromName: "Northwind Accounts",
    fromAddress: "accounts@northwind.example",
    agent: billing,
    receivedAt: at(8, 9, 41),
    body: "Hello,\n\nInvoice 2041 for November is attached. The total is EUR 480.00, due on 22 December.\n\nNorthwind Accounts",
    files: [{ id: "att_invoice", filename: "invoice-2041.pdf", sizeBytes: 48_213, href: null }],
  }),
  message({
    id: "msg_login",
    subject: "Cannot sign in after password reset",
    fromName: "Priya Raman",
    fromAddress: "priya@customer.example",
    agent: support,
    receivedAt: at(8, 8, 17),
    body: "I reset my password this morning and the new one is rejected. Can you check my account?\n\nPriya",
    files: [],
  }),
  message({
    id: "msg_report",
    subject: "Weekly market digest",
    fromName: "Contoso Research",
    fromAddress: "digest@contoso.example",
    agent: research,
    receivedAt: at(7, 16, 5),
    body: "This week: three product launches, one acquisition and two pricing changes worth a look.",
    files: [],
  }),
  message({
    id: "msg_receipt",
    subject: "Your payment was received",
    fromName: "Fabrikam Hosting",
    fromAddress: "billing@fabrikam.example",
    agent: billing,
    receivedAt: at(6, 11, 30),
    body: "We received your payment of EUR 36.00. No action is needed.",
    files: [],
  }),
];

const entry = (
  a: AgentRef,
  title: string,
  team: string,
  manager: ManagerRef | null,
): AgentEntry => ({
  ...a,
  title,
  team,
  manager: manager && { slug: manager.slug, name: manager.name },
  status: "active",
  messageCount: SAMPLE_MESSAGES.filter((m) => m.agent.slug === a.slug).length,
});

export const SAMPLE_AGENTS: AgentEntry[] = [
  entry(billing, "Invoices and payments", "Finance", operations),
  entry(operations, "Runs the agent team", "Operations", null),
  entry(research, "Market research", "Customer", support),
  entry(support, "Customer support", "Customer", operations),
];

/** The sample inbox, filtered and selected the way the live one is. */
export function sampleInbox(
  agentSlug: string | undefined,
  messageId: string | undefined,
  search?: string,
): InboxData {
  const agents = SAMPLE_AGENTS.map(({ slug, name, address }) => ({ slug, name, address }));
  const agentFilter = agents.find((a) => a.slug === agentSlug)?.slug ?? null;
  const q = (search ?? "").trim().slice(0, 100);
  const found = (m: MessageDetail): boolean =>
    [m.subject, m.fromName, m.fromAddress].some((v) => v.toLowerCase().includes(q.toLowerCase()));
  return {
    agents,
    agentFilter,
    q,
    deliveryOn: true,
    next: null,
    messages: SAMPLE_MESSAGES.filter(
      (m) => (!agentFilter || m.agent.slug === agentFilter) && (!q || found(m)),
    ),
    selected: SAMPLE_MESSAGES.find((m) => m.id === messageId) ?? null,
  };
}

/** Unbuilt features (deliveries, members, API keys) stay null, so the sample says "coming soon" like the live console. */
export const SAMPLE_SETTINGS: SettingsData = {
  members: null,
  apiKeys: null,
  domain: { name: MAIL_DOMAIN, addressPattern: `<agent>.sample@${MAIL_DOMAIN}` },
  audit: SAMPLE_MESSAGES.map((m) => ({
    id: `au_${m.id}`,
    at: m.receivedAt,
    action: "message.received",
    actor: "system",
    target: `message ${m.id}`,
  })),
};

/** Home's numbers, counted from the sample messages as of the newest one. */
const sampleStats = (): HomeData => {
  const today = dayOf(Math.max(...SAMPLE_MESSAGES.map((m) => m.receivedAt)));
  const perDay = SAMPLE_MESSAGES.map((m) => dayOf(m.receivedAt));
  return {
    agentCount: SAMPLE_AGENTS.length,
    activeAgents: SAMPLE_AGENTS.length,
    deactivatedAgents: 0,
    days: dailySeries(
      [...new Set(perDay)].map((day) => ({ day, count: perDay.filter((d) => d === day).length })),
      today,
    ),
    messageCount: SAMPLE_MESSAGES.length,
    storedBytes: SAMPLE_MESSAGES.reduce(
      (total, m) => total + m.body.length + m.files.reduce((n, f) => n + f.sizeBytes, 0),
      0,
    ),
    busiest: SAMPLE_AGENTS.filter((a) => a.messageCount)
      .map(({ slug, name, messageCount }) => ({ slug, name, count: messageCount }))
      .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug))
      .slice(0, BUSIEST_LIMIT),
    activity: SAMPLE_SETTINGS.audit.slice(0, 5),
    deliveryOn: true,
    creation: null,
  };
};

export const SAMPLE_HOME: HomeData = sampleStats();

export const sampleAgent = (slug: string) => ({
  agent: SAMPLE_AGENTS.find((a) => a.slug === slug) ?? null,
  reports: SAMPLE_AGENTS.filter((a) => a.manager?.slug === slug),
});
