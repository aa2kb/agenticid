import type { PgTable } from "drizzle-orm/pg-core";

import { toMermaid } from "./to-mermaid.ts";

/** Full markdown document written to backend/db/database-schema.md. */
export function toMarkdown(tables: readonly PgTable[]): string {
  return `# Database schema

Generated from \`db/schema.ts\` by \`pnpm run db:diagram\`. Do not edit by hand.
Clerk handles sign-in and sessions; users links each Clerk user (clerk_user_id) to our id.

\`\`\`mermaid
${toMermaid(tables)}
\`\`\`
`;
}
