import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage, Server } from "node:http";

/** What the shipped CLI sent with one request. */
type Call = { path: string; auth: string | undefined; agent: string | undefined };

/** A running API on this computer and the requests it got. */
export type KeyServer = { url: string; calls: readonly Call[]; server: Server };

const REFUSAL = { error: { code: "invalid_key", message: "That key is not valid" } };
const ME = {
  agent: {
    id: "ag_1",
    displayName: "Ada",
    address: "ada@mail.agenticid.cloud",
    status: "active",
  },
  scopes: ["mail:self"],
};

const describeCall = ({ url = "", headers }: IncomingMessage): Call => ({
  path: url,
  auth: headers.authorization,
  agent: headers["user-agent"],
});

/** Starts a real HTTP server that knows one agent and accepts only this key. */
export async function startKeyServer(key: string): Promise<KeyServer> {
  const calls: Call[] = [];
  const server = createServer((request, response) => {
    calls.push(describeCall(request));
    const isAllowed = request.headers.authorization === `Bearer ${key}`;
    response.setHeader("content-type", "application/json");
    response.statusCode = isAllowed ? 200 : 401;
    response.end(JSON.stringify(isAllowed ? ME : REFUSAL));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("The server has no port");
  return { url: `http://127.0.0.1:${address.port}`, calls, server };
}
