/** Whether anything in a body would be sent: undefined fields are not. */
export function hasValues(body: object): boolean {
  return Object.values(body).some((value) => value !== undefined);
}
