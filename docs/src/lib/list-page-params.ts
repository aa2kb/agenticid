import { source } from "./source";

/** The address parts of every docs page, which the build writes as files. */
export const listPageParams = (): ReturnType<typeof source.generateParams> =>
  source.generateParams();
