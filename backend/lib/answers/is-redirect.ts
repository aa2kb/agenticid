const FIRST_REDIRECT = 300;
const FIRST_CLIENT_ERROR = 400;

/** Whether an answer sends the caller to another address. */
export const isRedirect = ({ status }: Response): boolean =>
  status >= FIRST_REDIRECT && status < FIRST_CLIENT_ERROR;
