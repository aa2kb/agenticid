import { isScreen } from "./is-screen.ts";
import type { Settings } from "./settings.ts";
import type { Visit } from "./visit.ts";

type Answer =
  | { kind: "file"; name: string }
  | { kind: "forward" }
  | { kind: "refuse"; status: 403 | 404 };

const publicFile = /^\/(config\.json|licenses\.txt|index\.html|assets\/[\w.-]+\.(js|css|woff2?))$/;
const refused = { kind: "refuse", status: 403 } as const;
const missing = { kind: "refuse", status: 404 } as const;

function findFile({ isPageData, isRead, path }: Visit): string | undefined {
  if (!isRead || isPageData) return undefined;
  if (isScreen(path)) return "index.html";
  return publicFile.test(path) ? path.slice(1) : undefined;
}

const isSampleData = ({ isPageData, isRead, path }: Visit): boolean =>
  isRead && (path === "/api/health" || (isPageData && /^\/demo(?:\/[\w-]+)*$/.test(path)));

const isForBackend = ({ isPageData, path }: Visit): boolean =>
  (isPageData && isScreen(path)) || /^\/(api|sign-out)(\/|$)/.test(path);

/** A change, or any request that names its origin, must come from the console itself. */
const isForeign = ({ isRead, origin }: Visit, own: string): boolean =>
  origin === undefined ? !isRead : origin !== own;

function chooseBackendAnswer(visit: Visit, { isSample, origin }: Settings): Answer {
  if (isSample && !isSampleData(visit)) return refused;
  if (!isForBackend(visit)) return missing;
  return isForeign(visit, origin.origin) ? refused : { kind: "forward" };
}

/** Decides between a file of the console, the backend and a refusal. The checkout itself is never served. */
export function chooseAnswer(visit: Visit, settings: Settings): Answer {
  const isOwnHost = visit.host === settings.origin.host;
  if (!isOwnHost || !/^\/(?![\\/])/.test(visit.url)) return refused;
  const name = findFile(visit);
  return name === undefined ? chooseBackendAnswer(visit, settings) : { kind: "file", name };
}
