import { describe, expect, it } from "vitest";
import { changedFiles, itemSource, listedFiles, pin, repinTheme, themeEntry } from "./register.ts";
import {
  baseClass, checkUi, colourViolations, configViolations, fileHash, importViolations, isOwnCode, markupViolations, pinHash, registeredFiles,
  isApprovedItem, THEME_ITEM, type Registry,
} from "./rules.ts";

const messages = (source: string) => markupViolations("pages/x.tsx", source).map((v) => `${v.line} ${v.message}`);
const BUTTON = "export function Button() {}\n";
const META = { source: "reui-base:base-nova/x", revision: "r", cli: "4.24.1", installed: "2026-12-08" };
const item = (files: Record<string, string>) => ({ ...META, files });

describe("UI rules", () => {
  it("allows composing components inside plain layout wrappers", () => {
    expect(messages(`<div className="grid gap-4 p-6"><Card className="w-full max-w-sm"><span className="truncate text-sm text-muted-foreground">x</span></Card></div>`)).toEqual([]);
    expect(messages(`<header className="flex h-14 items-center gap-3 px-6"><Link href="/" className={buttonVariants({ variant: "link" })}>Home</Link></header>`)).toEqual([]);
    expect(messages(`<Button variant="outline" size="sm" onClick={() => go("border")}>Go</Button>`)).toEqual([]);
    expect(messages(`const [s] = useState<"idle" | "ok">("idle"); type P = ReturnType<typeof f>;`)).toEqual([]);
  });

  it("keeps accessible page structure: a real heading, a labelled input, a keyboard-operable link", () => {
    expect(messages(`<h1 className="text-4xl font-semibold">Welcome</h1>`)).toEqual([]);
    expect(messages(`<h2 className="text-lg text-muted-foreground">Usage</h2>`)).toEqual([]);
    expect(messages(`<Label htmlFor="email">Email</Label>\n<Input id="email" type="email" autoComplete="email" />`)).toEqual([]);
    expect(messages(`<Link href="/pricing" className={buttonVariants({ variant: "link" })}>Pricing</Link>`)).toEqual([]);
  });

  it("rejects hand-built elements, also animated ones", () => {
    expect(messages(`<button className="px-2">Go</button>`)).toEqual(["1 <button> is hand-built UI; use a ReUI or React Bits component"]);
    expect(messages(`<ul>\n  <motion.li layout>x</motion.li>\n</ul>`).map((m) => m.split(" ").slice(0, 2).join(" "))).toEqual(["1 <ul>", "2 <li>"]);
    expect(messages(`<motion.div animate={{ opacity: 1 }} />`)[0]).toContain("hand-made animation");
    expect(messages(`<svg viewBox="0 0 1 1" />`)).toHaveLength(1);
  });

  it("rejects raw HTML and embedded content", () => {
    for (const tag of ["script", "object", "embed", "iframe"]) expect(messages(`<${tag} src="x" />`)).toHaveLength(1);
    expect(messages(`<div dangerouslySetInnerHTML={{ __html: html }} />`)[0]).toContain("dangerouslySetInnerHTML");
    expect(messages(`<Card dangerouslySetInnerHTML={{ __html: html }} />`)[0]).toContain("dangerouslySetInnerHTML");
  });

  it("rejects visual styling on any element, inline styles, styled links and decorations", () => {
    expect(messages(`<span className={cn("size-2 rounded-full", tone)} />`)[0]).toContain("visual classes (rounded-full)");
    expect(messages(`<Card className="border-dashed shadow-none" />`)[0]).toContain("<Card> has visual classes (border-dashed shadow-none)");
    expect(messages(`<div className="dark:!bg-muted p-2" />`)[0]).toContain("dark:!bg-muted");
    expect(messages(`<div style={{ height: 4 }} />`)[0]).toContain("style");
    expect(messages(`<Card style={{ borderRadius: 0 }} />`)[0]).toContain("<Card style> is a per-instance visual override");
    expect(messages(`<Link href="/" className="text-sm">x</Link>`)[0]).toContain("<Link className>");
    expect(messages(`const tree = "before:absolute before:w-px";`)).toHaveLength(2);
  });

  it("styles links only with stock buttonVariants and never renders a link through Base UI Button", () => {
    expect(messages(`<Link href="/app" className={buttonVariants({ variant: "outline", size: "sm" })}>Open</Link>`)).toEqual([]);
    expect(messages(`<Link href="/app" className={cn(buttonVariants(), "px-8")}>Open</Link>`)[0]).toContain("<Link className>");
    expect(messages(`<Button render={<Link href="/" />} nativeButton={false}>x</Button>`)[0]).toContain('role="button"');
    expect(messages(`<SidebarMenuButton render={<Link href="/" />}>x</SidebarMenuButton>`)).toEqual([]);
  });

  it("approves only the GenAI and Agentframe templates, each in its own library folder", () => {
    expect(isApprovedItem("template/genai")).toBe(true);
    expect(isApprovedItem("template/agentframe")).toBe(true);
    expect(isApprovedItem("template/arclight")).toBe(false);
    expect(isOwnCode("src/templates/genai/lib/scene/stage.ts", new Map())).toBe(false);
    expect(isOwnCode("src/templates/agentframe/components/hero.tsx", new Map())).toBe(false);
    expect(isOwnCode("src/lib/brand.ts", new Map())).toBe(true);
  });

  it("reads Tailwind variants without breaking arbitrary values", () => {
    expect(baseClass("group-data-[x=y]:hover:-translate-y-px")).toBe("translate-y-px");
    expect(baseClass("[mask-image:url(a)]")).toBe("[mask-image:url(a)]");
  });

  it("rejects raw colours and other icon / animation libraries in our code", () => {
    expect(colourViolations("pages/a.tsx", `<p className="text-red-500" />`)).toHaveLength(1);
    expect(colourViolations("pages/a.tsx", `const c = "#ff0000";`)).toHaveLength(1);
    expect(colourViolations("src/lib/brand.ts", `export const BG = "#000000";`)).toHaveLength(1);
    expect(importViolations("pages/a.tsx", `import { X } from "lucide-react";\nimport gsap from "gsap";`)).toHaveLength(2);
    expect(importViolations("pages/a.tsx", `import { HomeIcon } from "@/components/icons";`)).toEqual([]);
    expect(importViolations("pages/a.tsx", `import { PikaIcon } from "@pikaicons/react";`)[0]!.message).toContain("Pikaicon");
    expect(importViolations("pages/a.tsx", `import StarIcon from "@/reui/icons/default/solid/star";`)).toEqual([]);
    expect(importViolations("pages/layout.tsx", `import { MotionConfig } from "motion/react";`)).toEqual([]);
    expect(importViolations("src/main.tsx", `import { MotionConfig } from "motion/react";`)).toEqual([]);
    expect(importViolations("pages/a.tsx", `import { motion } from "motion/react";`)[0]!.message).toContain("kit configuration");
  });

  it("keeps components.json on base-nova and the approved registries, with keys from env vars", () => {
    const config = (extra: object) => JSON.stringify({ style: "base-nova", registries: {
      "@reactbits-pro": { url: "https://pro.reactbits.dev/api/r/pro/{name}.json", headers: { Authorization: "Bearer ${REACTBITS_LICENSE_KEY}" } },
      "@reui": { url: "https://reui.io/r/{style}/{name}.json", headers: { Authorization: "Bearer ${REUI_LICENSE_KEY}" } },
      ...extra,
    } });
    expect(configViolations(config({}))).toEqual([]);
    expect(configViolations(JSON.stringify({ style: "new-york" }))[0]!.message).toContain("base-nova");
    expect(configViolations(config({ "@xyflow": "https://xyflow.com/r/{name}.json" }))[0]!.message).toContain("@xyflow is not approved");
    expect(configViolations(config({ "@reactbits-starter": "https://pro.reactbits.dev/api/r/starter/{name}.json", "@react-bits": "https://reactbits.dev/r/{name}.json" }))).toEqual([]);
    expect(configViolations(config({ "@react-bits": "https://evil.example/r/{name}.json" }))[0]!.message).toContain("@react-bits is not approved");
    expect(configViolations(config({ "@reactbits-pro": "http://pro.reactbits.dev/api/r/pro/{name}.json" }))[0]!.message).toContain("not approved");
    const literalKey = { url: "https://pro.reactbits.dev/api/r/pro/{name}.json", headers: { Authorization: "Bearer abc123" } };
    expect(configViolations(config({ "@reactbits-pro": literalKey }))[0]!.message).toContain("env var");
    expect(configViolations(config({ "@reui": "https://reui.io/r/{style}/{name}.json" }))).toEqual([]);
    expect(configViolations(config({ "@reui": "https://evil.example/r/{style}/{name}.json" }))[0]!.message).toContain("@reui is not approved");
  });

  it("pins installed files: unregistered, edited and missing files fail", () => {
    const registry = { "reui-base/button": item({ "src/components/ui/button.tsx": fileHash(BUTTON) }), "reui-base/card": item({ "src/components/ui/card.tsx": "x" }) };
    const files = new Map([
      ["src/components/ui/button.tsx", BUTTON],
      ["src/components/blocks/my-card.tsx", "export {}"],
      ["src/components/blocks/my-card.test.tsx", "export {}"],
    ]);
    expect(checkUi(files, registry).map((v) => `${v.file} ${v.message.split(":")[0]}`)).toEqual([
      "src/components/blocks/my-card.tsx not an installed ReUI or React Bits item",
      "src/components/ui/card.tsx listed in ui-registry.json but missing",
    ]);
    files.set("src/components/ui/button.tsx", BUTTON.replace("\n", "\r\n"));
    expect(checkUi(files, registry)).toHaveLength(2);
    files.set("src/components/ui/button.tsx", BUTTON.replace("Button", "Btn"));
    expect(checkUi(files, registry)[0]!.message).toContain("installed file was edited");
  });

  it("accepts only approved registry items with their source and revision", () => {
    const registry: Registry = {
      "@reactbits-starter/x-tw": item({}),
      "@reactbits-starter/x-css": item({}),
      "@react-bits/CountUp-TS-TW": item({}),
      "@react-bits/CountUp-JS-CSS": item({}),
      "@xyflow/base-node": item({}),
      "reui-base/badge": { ...META, revision: "", files: {} },
      "@reui/c-alert-1": item({}),
      "@reui/dashboard-1": item({}),
      "@reui/icons/default/solid/star": item({}),
      "@reui/icons/default/outline/all": item({}),
      "@reui/x/y": item({}),
    };
    expect(checkUi(new Map(), registry).map((v) => v.message.split(" ").slice(0, 4).join(" "))).toEqual([
      "@reactbits-starter/x-css is not from",
      "@react-bits/CountUp-JS-CSS is not from",
      "@xyflow/base-node is not from",
      "reui-base/badge lacks source, revision",
      "@reui/icons/default/outline/all is not from",
      "@reui/x/y is not from",
    ]);
  });

  it("allows only the stock theme stylesheet, pinned", () => {
    const files = new Map([["src/styles.css", ":root{}"], ["pages/app.css", ".x{}"]]);
    const stock: Registry = { [THEME_ITEM]: themeEntry(fileHash(":root{}"), "4.24.1") };
    expect(checkUi(files, stock).map((v) => v.file)).toEqual(["pages/app.css"]);
    expect(checkUi(files, {}).map((v) => v.message)).toContain('theme is not pinned: pin the stock theme (kit README, "Stock theme")');
    const edited = new Map([["src/styles.css", ":root{--primary:red}"]]);
    expect(checkUi(edited, stock).map((v) => v.message)).toEqual([
      "theme differs from stock: restore src/styles.css (only the registry tool's init and installed items write it)",
    ]);
  });

  it("allows only the ruled Clerk import on top of the stock theme", () => {
    const stockCss = '@import "tailwindcss";\n:root{}\n';
    const stock: Registry = { [THEME_ITEM]: themeEntry(fileHash(stockCss), "4.24.1") };
    const check = (css: string) => checkUi(new Map([["src/styles.css", css]]), stock).map((v) => v.message);
    const ruled = stockCss.replace("\n", '\n@import "@clerk/ui/themes/shadcn.css";\n');
    expect(check(ruled)).toEqual([]);
    expect(pinHash("src/styles.css", ruled)).toBe(fileHash(stockCss));
    expect(check(ruled.replace(":root{}", ":root{--primary:red}"))).toHaveLength(1);
    expect(check(ruled.replace("themes/shadcn.css", "themes/other.css"))).toHaveLength(1);
    expect(pinHash("src/components/ui/x.css", ruled)).toBe(fileHash(ruled));
  });

  it("re-pins the theme after an install only when it was stock before", () => {
    const stock: Registry = { [THEME_ITEM]: themeEntry("s", "4.24.1") };
    expect(repinTheme(stock, "s", "s2", "4.24.1").registry[THEME_ITEM]!.files).toEqual({ "src/styles.css": "s2" });
    expect(repinTheme(stock, "edited", "s3", "4.24.1")).toEqual({
      registry: stock,
      note: "not pinned: src/styles.css changed, but it was not the stock theme before this install",
    });
    expect(repinTheme(stock, "s", "s", "4.24.1").registry).toBe(stock);
  });

  it("approves Pikaicons one icon at a time", () => {
    expect(isApprovedItem("pikaicons/home-default")).toBe(true);
    expect(isApprovedItem("pikaicons/home-default:solid")).toBe(true);
    expect(isApprovedItem("pikaicons/home-default:neon")).toBe(false);
    expect(isApprovedItem(THEME_ITEM)).toBe(true);
  });

  it("only applies the markup rules to our own code", () => {
    const registered = registeredFiles({ "reui-base/sidebar": item({ "src/hooks/use-mobile.ts": "h" }) });
    expect(isOwnCode("pages/index.tsx", registered)).toBe(true);
    expect(isOwnCode("src/hooks/use-mobile.ts", registered)).toBe(false);
    expect(isOwnCode("src/reui/icons/default/solid/star.tsx", registered)).toBe(false);
    expect(isOwnCode("src/components/reui/alert.tsx", registered)).toBe(false);
    expect(isOwnCode("src/components/examples/c-alert-1.tsx", registered)).toBe(false);
    expect(isOwnCode("src/components/icons/home-default.tsx", registered)).toBe(false);
    expect(isOwnCode("src/components/ui/button.tsx", registered)).toBe(false);
    expect(isOwnCode("pages/a.test.tsx", registered)).toBe(false);
    expect(isOwnCode("src/server/email/templates.ts", registered)).toBe(false);
  });

  it("reads the files the registry CLI installed from its output", () => {
    expect(listedFiles("✔ Created 2 files:\n  - src/components/ui/button.tsx\n  - src/hooks/use-mobile.ts\nℹ Skipped 1 files:\n  - src/lib/utils.ts\n")).toEqual([
      "src/components/ui/button.tsx",
      "src/hooks/use-mobile.ts",
      "src/lib/utils.ts",
    ]);
    expect(listedFiles("+ src/components/icons/home-default.tsx  HomeIcon\n~ src/components/icons/index.ts\n+ pikaicons.json\n")).toEqual([
      "src/components/icons/home-default.tsx",
      "src/components/icons/index.ts",
    ]);
  });

  it("finds changed files (reported, never pinned unless the CLI listed them)", () => {
    expect(changedFiles({ "src/a.ts": "1", "src/b.ts": "2" }, { "src/a.ts": "1", "src/b.ts": "3", "src/c.ts": "4", "src/styles.css": "5" })).toEqual(["src/b.ts", "src/c.ts"]);
  });

  it("records each item's source and replaces its entry on reinstall", () => {
    const components = JSON.stringify({ registries: {
      "@reactbits-pro": { url: "https://pro.reactbits.dev/api/r/pro/{name}.json" },
      "@reui": { url: "https://reui.io/r/{style}/{name}.json" },
    } });
    expect(itemSource("reui-base/button", components)).toBe("reui-base:base-nova/button");
    expect(itemSource("@reactbits-pro/hero-33", components)).toBe("https://pro.reactbits.dev/api/r/pro/hero-33.json");
    expect(itemSource("@reui/icons/default/solid/star", components)).toBe("https://reui.io/r/base-nova/icons/default/solid/star.json");
    expect(itemSource("pikaicons/home-default:solid", components)).toBe("pikaicons:home-default:solid");
    const registry: Registry = { "reui-base/button": item({ "src/components/ui/button.tsx": "old", "src/old.ts": "o" }), "reui-base/label": item({ "src/components/ui/label.tsx": "l" }) };
    const after = { "src/components/ui/button.tsx": "new", "src/components/ui/label.tsx": "l2" };
    const next = pin(registry, "reui-base/button", { ...META, revision: "r2" }, Object.keys(after), after);
    expect(next["reui-base/button"]).toEqual({ ...META, revision: "r2", files: { "src/components/ui/button.tsx": "new" } });
    expect(next["reui-base/label"]!.files).toEqual({ "src/components/ui/label.tsx": "l2" });
  });
});
