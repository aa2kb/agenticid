import { expect, it } from "vitest";

import { jsonLdScript } from "./json-ld-script";

it("escapes a closing script tag in structured data", () => {
  expect(jsonLdScript({ "@type": "Thing", name: "</script><b>" }).innerHTML).not.toContain(
    "</script>",
  );
});

it("puts several items in one graph", () => {
  const { innerHTML } = jsonLdScript([{ "@type": "Thing" }]);
  expect(JSON.parse(innerHTML)).toEqual({
    "@context": "https://schema.org",
    "@graph": [{ "@type": "Thing" }],
  });
});
