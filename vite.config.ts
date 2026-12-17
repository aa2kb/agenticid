import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { voidReact } from "@void/react/plugin";
import { defineConfig } from "vite";
import { voidPlugin } from "void";

export default defineConfig({
  plugins: [voidPlugin(), voidReact({ react: { compiler: true } }), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5197,
    strictPort: true,
  },
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
});
