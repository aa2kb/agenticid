import type { Flag } from "../types";

/** The flags for the text and the files of a message. */
export const BODY_FLAGS: Flag[] = [
  {
    name: "text",
    type: "string",
    description: "Message text, or - to read it from standard input",
  },
  {
    name: "text-file",
    type: "string",
    description: "Read the message text from a file, or - for standard input",
  },
  { name: "html-file", type: "string", description: "Optional HTML version, read from a file" },
  {
    name: "attach",
    type: "list",
    description:
      "Attach a file (repeat the flag or separate paths with commas; 10 files, 10 MiB in all)",
  },
];
