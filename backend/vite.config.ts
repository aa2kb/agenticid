import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { voidReact } from "@void/react/plugin";
import { defineConfig } from "vite";
import { voidPlugin } from "void";

// "@/server/x" is lib/x and "@/lib/x" is lib/shared/x: the shape these imports had before the standard layout.
const here = import.meta.dirname;

export default defineConfig({
  plugins: [voidPlugin(), voidReact({ react: { compiler: true } }), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5197,
    strictPort: true,
  },
  resolve: {
    alias: [
      { find: /^@\/server\//, replacement: `${path.resolve(here, "lib")}/` },
      { find: /^@\/lib\//, replacement: `${path.resolve(here, "lib/shared")}/` },
    ],
  },
});
