import type { useWorkspaceSetup } from "@/hooks/use-workspace-setup";
import { MAIL_DOMAIN } from "@/lib/brand";

export type WorkspaceFlow = ReturnType<typeof useWorkspaceSetup>;

/** While an action runs the button ignores presses but keeps the keyboard, so a failure can be retried at once. */
export const pendingProps = (flow: WorkspaceFlow) => ({ disabled: flow.pending !== null, focusableWhenDisabled: flow.pending !== null });

/** What the address will look like while it is typed. */
export const addressPreview = (slug: string) => `<agent>.${slug || "team"}@${MAIL_DOMAIN}`;
