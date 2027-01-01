/** Who a message is from, as an email header writes it. */
export const senderLine = (message: { fromName: string | null; fromAddress: string }): string =>
  message.fromName ? `${message.fromName} <${message.fromAddress}>` : message.fromAddress;
