/** Hands a mail to the local Worker's email handler and returns its answer. No mail leaves the machine. */
export async function deliverMail(
  origin: string,
  { to, mail }: { to: string; mail: Uint8Array<ArrayBuffer> },
): Promise<string> {
  const query = new URLSearchParams({ from: "sample@example.com", to });
  const response = await fetch(`${origin}/cdn-cgi/handler/email?${query}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: mail,
  });
  const answer = await response.text();
  return answer.trimEnd();
}
