const WORKERS_RUNTIME = "Cloudflare-Workers";

const field = (value: unknown, name: string): unknown =>
  typeof value === "object" && value !== null ? Reflect.get(value, name) : undefined;

/** A binding of the running Worker by its name; undefined without it, and outside a Worker, where there are none. */
export async function workerBinding(name: string): Promise<unknown> {
  if (navigator.userAgent !== WORKERS_RUNTIME) return undefined;
  const module = "cloudflare:workers";
  const loaded: unknown = await import(/* @vite-ignore */ module);
  return field(field(loaded, "env"), name);
}
