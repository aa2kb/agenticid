type RequestAccessPath = "/request-access" | `/request-access?${string}`;

/** The waiting list page, with the email filled in when we have one. */
export const requestAccessPath = (email: string): RequestAccessPath =>
  email ? `/request-access?${new URLSearchParams({ email }).toString()}` : "/request-access";
