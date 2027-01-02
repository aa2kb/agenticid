import { env } from "void/env";

/** False while no mail is routed to this app (MAIL_DELIVERY). */
export const mailDeliveryOn = (): boolean => env.MAIL_DELIVERY === "on";
