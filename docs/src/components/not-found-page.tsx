import Link from "next/link";
import type { ReactElement } from "react";

/** The page for an address that does not exist. */
export function NotFoundPage(): ReactElement {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p>
        Go back to the{" "}
        <Link href="/" className="font-medium underline">
          documentation home
        </Link>
        .
      </p>
    </main>
  );
}
