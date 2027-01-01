import type { IncomingMessage, ServerResponse } from "node:http";
import { request as requestHttp } from "node:http";
import { request as requestHttps } from "node:https";

import { requestHeaders } from "./request-headers.ts";
import { responseHeaders } from "./response-headers.ts";
import type { Settings } from "./settings.ts";
import { describeVisit } from "./visit.ts";

const badGateway = 502;

type Exchange = { request: IncomingMessage; response: ServerResponse };

/** Passes a request on to the backend and its answer back to the browser. */
export function forwardRequest({ request, response }: Exchange, settings: Settings): void {
  const visit = describeVisit(request);
  const send = settings.api.protocol === "https:" ? requestHttps : requestHttp;
  const headers = requestHeaders(request.headers, { ...settings, visit });
  const upstream = send(settings.api, { path: visit.url, method: request.method, headers });
  upstream.on("response", (answer) => {
    const status = answer.statusCode ?? badGateway;
    console.log(request.method, visit.isPageData ? "page data" : "API", status);
    response.writeHead(status, responseHeaders(answer.headers, settings));
    answer.pipe(response);
  });
  upstream.on("error", (error) => {
    console.error("The backend did not answer:", error.message);
    if (response.headersSent) response.destroy();
    else response.writeHead(badGateway).end();
  });
  request.pipe(upstream);
}
