/** The Worker's static files (the ASSETS binding). */
export type StaticAssets = { fetch: (request: Request) => Promise<Response> };
