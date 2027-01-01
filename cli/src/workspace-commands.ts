import { bool, enc, need, pos, query, str, YES } from "./helpers";
import { pretty } from "./render";
import { CliError, EXIT } from "./types";
import type { Command, Context, Flag } from "./types";

const field = (name: string, description: string): Flag => ({ name, description, type: "string" });
const slugArg = { name: "slug", required: true, description: "Workspace part of the mail address" };
const usage = (message: string) => new CliError("usage", message, EXIT.usage);

function member(c: Context) {
  if (c.apiUrl !== "https://app.agenticid.cloud" && c.parsed.flags["api-url"] !== c.apiUrl) {
    throw usage("Specify a custom server explicitly with --api-url for a member session");
  }
  const token = c.io.env.AGENTICID_SESSION_TOKEN?.trim();
  if (!token) {
    throw new CliError(
      "not_signed_in",
      "Set AGENTICID_SESSION_TOKEN to a short-lived member session",
      EXIT.signIn,
    );
  }
  return token;
}

async function request(c: Context, path: string, body?: unknown) {
  const session = !c.key && c.io.env.AGENTICID_SESSION_TOKEN ? member(c) : undefined;
  const result = await c.call(
    body ? "PATCH" : "GET",
    `${session ? "/api" : "/v1"}/workspace/${path}`,
    body,
    session,
    false,
    session ? { headers: { origin: new URL(c.apiUrl).origin } } : undefined,
  );
  c.io.out(pretty(result));
}

async function logoFile(c: Context, file: string) {
  const type = ({ png: "png", svg: "svg+xml", webp: "webp" } as Record<string, string>)[
    file.split(".").pop()!.toLowerCase()
  ];
  if (!type) throw usage("Choose an SVG, PNG or WebP");
  const bytes = await c.io.readFile(file);
  if (bytes.length >= 512 * 1024) throw usage("Choose a logo under 512 KiB");
  return `data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`;
}

export const workspaceCommands: Command[] = [
  {
    path: ["workspace", "address"],
    summary: "Show the workspace mail suffix and next allowed change",
    example: "agenticid workspace address",
    positionals: [],
    flags: [],
    run: (c) => request(c, "address"),
  },
  {
    path: ["workspace", "check"],
    summary: "Check address availability and see the reason for a refusal",
    example: "agenticid workspace check acme-labs",
    positionals: [slugArg],
    flags: [],
    run: (c) => request(c, `availability${query({ slug: pos(c, 0) })}`),
  },
  {
    path: ["workspace", "create"],
    summary: "Create a workspace as an eligible signed-in member using AGENTICID_SESSION_TOKEN",
    example: 'agenticid workspace create acme-labs --name "Acme Labs"',
    positionals: [slugArg],
    flags: [field("name", "Workspace name")],
    run: async (c) => {
      const result = await c.call(
        "POST",
        "/api/workspaces",
        { name: need(c, "name"), slug: pos(c, 0) },
        member(c),
        false,
        { headers: { origin: new URL(c.apiUrl).origin } },
      );
      c.io.out(pretty(result));
    },
  },
  {
    path: ["workspace", "rename"],
    summary:
      "Change all agent addresses once per 24 hours (Admin). The old addresses stop receiving mail.",
    example: "agenticid workspace rename acme-labs --from acme-studio --yes",
    positionals: [slugArg],
    flags: [field("from", "Current workspace mail suffix"), YES],
    run: async (c) => {
      const currentSlug = need(c, "from");
      const slug = pos(c, 0)!;
      if (!bool(c, "yes")) {
        throw usage(
          currentSlug +
            " → " +
            slug +
            ". All old agent addresses stop receiving mail. Confirm with --yes",
        );
      }
      await request(c, "address", { currentSlug, slug, confirm: true });
    },
  },
  {
    path: ["workspace", "branding"],
    summary: "Show the workspace header, colours and current logo URL",
    example: "agenticid workspace branding",
    positionals: [],
    flags: [],
    run: (c) => request(c, "branding"),
  },
  {
    path: ["workspace", "brand"],
    summary: "Change workspace branding (Admin)",
    example:
      'agenticid workspace brand --header on --accent "#2563eb" --background "#18181b" --text "#ffffff" --logo mark.svg',
    positionals: [],
    flags: [
      field("header", "Public header on or off"),
      field("accent", "Accent #rrggbb"),
      field("background", "Header background #rrggbb"),
      field("text", "Header text #rrggbb"),
      field("logo", "SVG, PNG or WebP under 512 KiB"),
      { name: "reset-logo", type: "boolean", description: "Remove the custom logo" },
    ],
    run: async (c) => {
      const header = str(c, "header");
      const file = str(c, "logo");
      const reset = bool(c, "reset-logo");
      if (file && reset) throw usage("Choose --logo or --reset-logo");
      if (header !== undefined && header !== "on" && header !== "off") {
        throw usage("--header must be on or off");
      }
      await request(c, "branding", {
        publicHeader: header === undefined ? undefined : header === "on",
        accent: str(c, "accent"),
        headerBackground: str(c, "background"),
        headerText: str(c, "text"),
        logo: file ? await logoFile(c, file) : reset ? null : undefined,
      });
    },
  },
  {
    path: ["workspace", "logo"],
    summary: "Save a published logo using the last segment of its URL",
    example: "agenticid workspace logo <token> --out logo.svg",
    positionals: [{ name: "token", description: "Current logo link token", required: true }],
    flags: [field("out", "Destination file")],
    run: async (c) => {
      const file = need(c, "out");
      const data = await c.call(
        "GET",
        `/v1/workspace/logo/${enc(c, 0)}`,
        undefined,
        undefined,
        true,
        { anonymous: true },
      );
      await c.io.writeFile(file, data as Uint8Array);
      c.io.out(pretty({ file }));
    },
  },
];
