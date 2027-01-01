/** What an event may hold. The API's schemas and the services use these. */
export const REPEATS = ["none", "daily", "weekly", "monthly"] as const;
/** The answers a guest can give. */
export const RESPONSES = ["accepted", "tentative", "declined"] as const;

export const TITLE_MAX = 200;
export const NOTES_MAX = 4000;
export const LOCATION_MAX = 500;
export const GUESTS_MAX = 50;
export const EMAIL_MAX = 254;
