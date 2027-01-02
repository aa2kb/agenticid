/** The MCP tools: each calls the same service functions as the REST routes, so limits, isolation and audit are identical. */
import {
  addCommentTool,
  editCommentTool,
  listCommentsTool,
  removeCommentTool,
} from "./comment-tools";
import {
  getAttachmentTool,
  getMessageTool,
  getThreadTool,
  listMessagesTool,
  listThreadsTool,
} from "./mail-read-tools";
import { markMessageTool, replyToEmailTool, sendEmailTool } from "./mail-write-tools";
import type { Tool } from "./tool";
import { resolveItemTool, searchTool, whoamiTool } from "./workspace-tools";

/** Every tool, in the order an agent sees them. */
export const tools: readonly Tool[] = [
  whoamiTool,
  listMessagesTool,
  getMessageTool,
  markMessageTool,
  listThreadsTool,
  getThreadTool,
  sendEmailTool,
  replyToEmailTool,
  getAttachmentTool,
  searchTool,
  resolveItemTool,
  listCommentsTool,
  addCommentTool,
  editCommentTool,
  removeCommentTool,
];

/** Every tool by its name. */
export const toolByName: ReadonlyMap<unknown, Tool> = new Map(
  tools.map((tool) => [tool.name, tool]),
);
