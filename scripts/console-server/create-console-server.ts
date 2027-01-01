import type { Server } from "node:http";
import { createServer } from "node:http";
import { resolve } from "node:path";

import { chooseAnswer } from "./choose-answer.ts";
import { forwardRequest } from "./forward-request.ts";
import { sendFile } from "./send-file.ts";
import type { Settings } from "./settings.ts";
import { describeVisit } from "./visit.ts";

/** A server for the compiled console that passes API calls and page data on to the backend. */
export function createConsoleServer(settings: Settings): Server {
  return createServer((request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    const answer = chooseAnswer(describeVisit(request), settings);
    if (answer.kind === "file") sendFile(response, resolve(settings.root, answer.name));
    else if (answer.kind === "refuse") response.writeHead(answer.status).end();
    else forwardRequest({ request, response }, settings);
  });
}
