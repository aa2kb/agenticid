import { YES_FLAG } from "../../flags/confirm-action";
import { isOn } from "../../flags/is-on";
import { readArgument } from "../../flags/read-argument";
import { requireText } from "../../flags/require-text";
import { textFlag } from "../../flags/text-flag";
import { usageError } from "../../flags/usage-error";
import type { Command } from "../../types";
import { callWorkspace } from "../../workspace/call-workspace";
import { SLUG_ARGUMENT } from "../../workspace/slug-argument";

/** `agenticid workspace rename`. */
export const workspaceRename: Command = {
  path: ["workspace", "rename"],
  summary:
    "Change all agent addresses once per 24 hours (Admin). The old addresses stop receiving mail.",
  example: "agenticid workspace rename acme-labs --from acme-studio --yes",
  positionals: [SLUG_ARGUMENT],
  flags: [textFlag("from", "Current workspace mail suffix"), YES_FLAG],
  run: async (context) => {
    const currentSlug = requireText(context, "from");
    const slug = readArgument(context, 0);
    if (!isOn(context, "yes")) {
      throw usageError(
        `${currentSlug} → ${slug}. All old agent addresses stop receiving mail. Confirm with --yes`,
      );
    }
    await callWorkspace(context, "address", { currentSlug, slug, confirm: true });
  },
};
