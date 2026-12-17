/**
 * Sample Drive for the Agentframe design preview (issue 140): three drives with folders and files, served from the
 * browser to the Drive screen in place of /api/drives, so the real screen can be reviewed without signing in.
 * Reads answer from memory (browsing, search, previews of text files); every change is refused.
 */
import { intercept, json, missing } from "@/lib/demo/preview-fetch";
import type { Candidates, Drive, DriveNode, Grants, Listing } from "./types";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 12, 9, 0);

const OPERATIONS = { id: "ag_operations", name: "Operations" };
const BILLING = { id: "ag_billing", name: "Billing" };

const drive = (id: string, kind: Drive["kind"], name: string, role: Drive["role"], owner: Drive["owner"]): Drive => ({
  id,
  kind,
  name,
  role,
  owner,
  storage: "ready",
  createdAt: NOW - 90 * DAY,
  updatedAt: NOW - 2 * DAY,
});

const DRIVES: Drive[] = [
  drive("dr_billing", "private", "Billing", "owner", BILLING),
  drive("dr_finance", "shared", "Finance team", "editor", OPERATIONS),
  drive("dr_handbook", "shared", "Company handbook", "viewer", OPERATIONS),
];

const node = (id: string, name: string, parentId: string | null, kind: DriveNode["kind"], contentType: string | null, size: number | null, age: number): DriveNode => ({
  id,
  kind,
  name,
  parentId,
  contentType,
  size,
  createdBy: "Billing",
  createdAt: NOW - (age + 20) * DAY,
  updatedAt: NOW - age * DAY,
});
const folder = (id: string, name: string, parentId: string | null, age: number) => node(id, name, parentId, "folder", null, null, age);
const file = (id: string, name: string, parentId: string | null, type: string, size: number, age: number) => node(id, name, parentId, "file", type, size, age);

const NODES: Record<string, DriveNode[]> = {
  dr_billing: [
    folder("fo_invoices", "Invoices", null, 3),
    folder("fo_contracts", "Contracts", null, 20),
    folder("fo_drafts", "Drafts", null, 1),
    file("fi_notes", "Renewal notes.md", null, "text/markdown", 1_240, 1),
    file("fi_accounts", "Accounts.csv", null, "text/csv", 5_820, 6),
    file("fi_summary", "Q4 summary.pdf", null, "application/pdf", 241_000, 8),
    file("fi_inv_2041", "INV-2041.pdf", "fo_invoices", "application/pdf", 88_400, 3),
    file("fi_inv_2040", "INV-2040.pdf", "fo_invoices", "application/pdf", 86_100, 11),
    file("fi_inv_sum", "Invoice summary.csv", "fo_invoices", "text/csv", 2_960, 3),
    file("fi_msa", "Northwind MSA.pdf", "fo_contracts", "application/pdf", 412_000, 40),
  ],
  dr_finance: [
    folder("fo_budget", "Budget 2027", null, 5),
    file("fi_policy", "Payment policy.md", null, "text/markdown", 2_100, 14),
    file("fi_budget", "Budget draft.csv", "fo_budget", "text/csv", 7_400, 5),
  ],
  dr_handbook: [
    file("fi_welcome", "Welcome.md", null, "text/markdown", 1_800, 60),
    file("fi_security", "Security basics.md", null, "text/markdown", 3_200, 45),
  ],
};

const TEXT: Record<string, string> = {
  fi_notes: "# Renewal notes\n\n- Northwind Ltd: quote sent 8 December, waiting for their reply.\n- Harbor & Pine: renewal due in February, no changes expected.\n- Brightside: asked for a call about the Team plan.\n",
  fi_accounts: "account,plan,monthly revenue,renewal\nNorthwind Ltd,Starter,300.00,2027-01-01\nHarbor & Pine Ltd,Team,437.07,2027-02-04\nLumen Works Ltd,Enterprise,574.14,2027-03-07\n",
  fi_inv_sum: "invoice,customer,amount,status\nINV-2041,Northwind Ltd,480.00,due\nINV-2040,Harbor Print,120.00,paid\n",
  fi_policy: "# Payment policy\n\nInvoices are paid within 30 days. Anything over 5,000 needs a second look from Operations.\n",
  fi_budget: "line,amount\nTools,12000\nHosting,8400\nContractors,21000\n",
  fi_welcome: "# Welcome\n\nThis handbook is read-only. Ask Operations if something is missing.\n",
  fi_security: "# Security basics\n\nEvery agent has its own address, files and key. Keys are shown once.\n",
};

const GRANTS: Grants = { owner: BILLING, grants: [{ id: "gr_1", subject: { type: "agent", id: "ag_support", name: "Support" }, role: "viewer", createdAt: NOW - 10 * DAY }] };
const CANDIDATES: Candidates = {
  agents: [
    { id: "ag_operations", name: "Operations", slug: "operations" },
    { id: "ag_research", name: "Research", slug: "research" },
    { id: "ag_support", name: "Support", slug: "support" },
  ],
  teams: [{ id: "tm_finance", name: "Finance", kind: "custom" }, { id: "tm_all", name: "All Agents", kind: "all_agents", label: "All Agents" }],
};

function listing(driveId: string, params: URLSearchParams): Listing {
  const all = NODES[driveId] ?? [];
  const parent = params.get("parent") || null;
  const q = params.get("q")?.trim().toLowerCase();
  const items = q ? all.filter((n) => n.name.toLowerCase().includes(q)) : all.filter((n) => n.parentId === parent);
  const current = parent ? (all.find((n) => n.id === parent) ?? null) : null;
  const path: DriveNode[] = [];
  for (let at = current; at; at = at.parentId ? (all.find((n) => n.id === at?.parentId) ?? null) : null) path.unshift(at);
  const sorted = [...items].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "folder" ? -1 : 1));
  return { folder: current, path, items: sorted, next: null };
}

function answer(path: string[], params: URLSearchParams): Response {
  if (path.length === 0) return json({ drives: DRIVES });
  const [driveId, part, nodeId, tail] = path;
  if (!DRIVES.some((d) => d.id === driveId)) return missing();
  if (part === "nodes") return json(listing(driveId, params));
  if (part === "grants") return json(GRANTS);
  if (part === "candidates") return json(CANDIDATES);
  if (part === "files" && nodeId && tail === "content") {
    const found = (NODES[driveId] ?? []).find((n) => n.id === nodeId);
    if (!found) return missing();
    const text = TEXT[nodeId] ?? "Sample file: the preview has no stored bytes for this one.";
    return new Response(text, { headers: { "content-type": found.contentType?.startsWith("text/") ? `${found.contentType}; charset=utf-8` : "text/plain; charset=utf-8" } });
  }
  return missing();
}

let installed = false;

/** Sends the Drive screen's reads to the sample drives above. Safe to call more than once; browser only. */
export function installSampleDrive(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  intercept("/api/drives", answer);
}
