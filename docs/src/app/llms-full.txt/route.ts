import { servePageList } from "@/lib/serve-page-list";

export const revalidate = false;

/** The docs for AI agents, as one text file. */
export const GET = async (): Promise<Response> => servePageList("/llms-full.txt");
