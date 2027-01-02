import { ApiProblemError } from "../api/problem";

/** The provider's rules for one domain. */
export const MAX_RULES = 200;

const CODE = "mail_routing_limit";

/** The answer when the domain has no room for another rule. */
export const routingLimit = {
  refusal: (): ApiProblemError =>
    new ApiProblemError(
      409,
      CODE,
      `This mail domain has reached its limit of ${MAX_RULES} routing rules. Contact the operator.`,
    ),
  isReached: (error: unknown): boolean => error instanceof ApiProblemError && error.code === CODE,
} as const;
