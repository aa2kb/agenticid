import { Hono } from "hono";
import type { Context } from "hono";
import { expect } from "vitest";
import type { CloudEnv } from "void";

import hosts from "../../../../middleware/00.hosts";
import clerk from "../../../../middleware/01.clerk";
import { TEST_ORIGIN } from "../../../support/app";
import { readPaths } from "./read-paths";
import type { Fixture } from "./seed";

type Get = (context: Context<CloudEnv>) => unknown;

function headers(url: string, { key, secret, cookie }: Fixture): Record<string, string> {
  if (url.startsWith("/v1/") || url === "/mcp") return { authorization: `Bearer ${key}` };
  if (url.startsWith("/git/")) return { authorization: `Basic ${btoa(`git:${secret}`)}` };
  return { cookie: `__session=${cookie}; __client_uat=1` };
}

async function checkRead(url: string, response: Response, database: string): Promise<void> {
  if (url === "/api/search?query=invoice&agent=boss") expect(response.ok).toBe(true);
  expect(response.status, url).toBeLessThan(500);
  if (
    [
      "/v1/search?",
      `/v1/databases/${database}/usage`,
      "/v1/me/messages",
      "/git/",
      "/api/health",
    ].some((prefix) => url.startsWith(prefix))
  ) {
    expect(response.ok, url).toBe(true);
  }
  await response.arrayBuffer();
}

/** Mount every GET export, including handlers omitted from the ordinary test harness. */
export async function readRoutes(data: Fixture): Promise<{ files: number; paths: number }> {
  const modules = import.meta.glob<{ GET?: Get }>("../../../../routes/**/*.ts", { eager: true });
  const files = Object.entries(modules).filter(([, route]) => route.GET);
  expect(files.length).toBeGreaterThanOrEqual(60);
  const paths = readPaths(data);
  for (const [file, handler] of files) {
    const get = handler.GET;
    expect.assert(get);
    const route = file.slice("../../../../routes".length).replace(/(\/index)?\.ts$/, "");
    const pattern = route.replaceAll(/\[\.\.\.\w+\]/g, "*").replaceAll(/\[(\w+)\]/g, ":$1");
    const app = new Hono<CloudEnv>()
      .use("*", hosts)
      .use("*", clerk)
      .get(pattern, async (context) => {
        const result = await get(context);
        return result instanceof Response ? result : context.json(result ?? null);
      });
    expect(app.routes.at(-1)?.method).toBe("GET");

    for (const url of paths.targets(route, pattern)) {
      const response = await app.request(TEST_ORIGIN + url, { headers: headers(url, data) });
      await checkRead(url, response, data.database);
    }
  }
  return { files: files.length, paths: paths.count };
}
