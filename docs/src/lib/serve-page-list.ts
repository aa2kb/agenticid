import { docsLlms } from "./source";

/** Answers with one of the text files that list the docs for AI agents. */
export async function servePageList(path: `/${string}`): Promise<Response> {
  const response = await docsLlms.serve(path);
  if (!response) throw new Error(`The docs have no ${path}`);
  return response;
}
