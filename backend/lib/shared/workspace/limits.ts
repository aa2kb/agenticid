/** What a workspace name and address may be, and how many a person may have. Shared by the form and the API. */
export const NAME_MIN = 2;
export const NAME_MAX = 60;

/** The `<workspace>` part of `<agent>.<workspace>@mail.agenticid.cloud`: 3-32 of a-z, 0-9 and inner hyphens. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;
export const SLUG_MAX = 32;

/** How many workspaces one person may create. */
export const WORKSPACE_LIMIT = 3;
export const WORKSPACE_LIMIT_MESSAGE = `You've created ${WORKSPACE_LIMIT} teams, the most allowed`;
