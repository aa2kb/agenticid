import type { Command } from "../../types";
import { mailAttachment } from "./attachment";
import { mailList } from "./list";
import { mailMark } from "./mark";
import { mailRead } from "./read";
import { mailReply } from "./reply";
import { mailSend } from "./send";
import { mailThread } from "./thread";
import { mailThreads } from "./threads";

/** The `mail` commands, in the order the help lists them. */
export const MAIL_COMMANDS: readonly Command[] = [
  mailList,
  mailRead,
  mailSend,
  mailReply,
  mailThreads,
  mailThread,
  mailMark,
  mailAttachment,
];
