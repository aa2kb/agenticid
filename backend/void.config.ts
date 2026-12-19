import { defineConfig } from "void/config";

export default defineConfig({
  routing: { typedRoutes: true },
  head: {
    title: "AgenticID",
    htmlAttrs: { lang: "en", class: "dark" },
    meta: [
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#0a0a0a" },
      // Not indexed unless a public page says otherwise: its head() sets "index, follow" (backend/lib/shared/seo/head.ts, docs/features/seo-and-blog.md).
      { name: "robots", content: "noindex, nofollow" },
    ],
    link: [
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  },
  worker: {
    compatibility_date: "2026-12-01",
    compatibility_flags: ["nodejs_compat"],
  },
  cloudflare: {
    name: "agenticid-local",
    workers_dev: false,
    preview_urls: false,
    d1_databases: [{binding: "DB", database_name: "local", database_id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"}],
    r2_buckets: [{binding:"STORAGE", bucket_name:"local-mail"}],
    send_email: [{name:"SEND_EMAIL"}],
    ...(process.env.AI_SEARCH_NAMESPACE ? {ai_search_namespaces:[{binding:"AI_SEARCH",namespace:process.env.AI_SEARCH_NAMESPACE}]} : {}),
    ...(process.env.ARTIFACTS_NAMESPACE ? {artifacts:[{binding:"ARTIFACTS",namespace:process.env.ARTIFACTS_NAMESPACE}]} : {}),
  },
});
