import { defineHead } from "void";

import { notFoundHead } from "@/lib/seo/pages";

/** An unknown address answers 404 with its own title and is never indexed . */
export const head = defineHead(() => notFoundHead());
