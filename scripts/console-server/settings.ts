/** Where the local console server listens, and the backend behind it. */
export type Settings = {
  api: URL;
  /** True without a Clerk key: the console shows sample data, and nobody can sign in. */
  isSample: boolean;
  origin: URL;
  port: number;
  root: string;
};
