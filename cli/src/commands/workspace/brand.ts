import { isOn } from "../../flags/is-on";
import { readFilledText } from "../../flags/read-filled-text";
import { readText } from "../../flags/read-text";
import { textFlag } from "../../flags/text-flag";
import { usageError } from "../../flags/usage-error";
import type { Command, Context } from "../../types";
import { callWorkspace } from "../../workspace/call-workspace";
import { readLogo } from "../../workspace/read-logo";

function readHeader(context: Context): boolean | undefined {
  const header = readText(context, "header");
  if (header === undefined) return undefined;
  if (header === "on" || header === "off") return header === "on";
  throw usageError("--header must be on or off");
}

/** Reads the new logo: null removes the one there is. */
async function chooseLogo(context: Context): Promise<string | null | undefined> {
  const file = readFilledText(context, "logo");
  if (file !== undefined) return readLogo(context, file);
  return isOn(context, "reset-logo") ? null : undefined;
}

/** `agenticid workspace brand`. */
export const workspaceBrand: Command = {
  path: ["workspace", "brand"],
  summary: "Change workspace branding (Admin)",
  example:
    'agenticid workspace brand --header on --accent "#2563eb" --background "#18181b" --text "#ffffff" --logo mark.svg',
  positionals: [],
  flags: [
    textFlag("header", "Public header on or off"),
    textFlag("accent", "Accent #rrggbb"),
    textFlag("background", "Header background #rrggbb"),
    textFlag("text", "Header text #rrggbb"),
    textFlag("logo", "SVG, PNG or WebP under 512 KiB"),
    { name: "reset-logo", type: "boolean", description: "Remove the custom logo" },
  ],
  run: async (context) => {
    if (readFilledText(context, "logo") !== undefined && isOn(context, "reset-logo")) {
      throw usageError("Choose --logo or --reset-logo");
    }
    await callWorkspace(context, "branding", {
      publicHeader: readHeader(context),
      accent: readText(context, "accent"),
      headerBackground: readText(context, "background"),
      headerText: readText(context, "text"),
      logo: await chooseLogo(context),
    });
  },
};
