import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default function NotFound(): ReactElement {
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
