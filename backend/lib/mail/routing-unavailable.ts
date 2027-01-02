import { ApiProblem } from "../api/problem";

/** The answer when routes cannot be read or changed right now, or when something is not as expected. */
export const routingUnavailable = (): ApiProblem =>
  new ApiProblem(503, "mail_routing_unavailable", "Mail routing is unavailable. Retry shortly.");
