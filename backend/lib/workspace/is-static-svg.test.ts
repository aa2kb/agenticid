import { expect, it } from "vitest";

import { isStaticSvg } from "./is-static-svg";

const isStaticMarkup = (markup: string): boolean => isStaticSvg(new TextEncoder().encode(markup));

it.each([
  '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>',
  '<?xml version="1.0"?>\n<svg viewBox="0 0 1 1"><title>Logo</title></svg>',
  '<svg><linearGradient id="a"><stop offset="0"/></linearGradient><rect fill="url(#a)"/></svg>',
])("accepts a drawing: %s", (markup) => {
  expect(isStaticMarkup(markup)).toBe(true);
});

it.each([
  "<html></html>",
  "<svg><path d='M0 0'>",
  "<svg><script/></svg>",
  "<svg><foreignObject></foreignObject></svg>",
  "<svg><image src='x'/></svg>",
  '<svg onload="x()"/>',
  '<svg><path style="fill:red"/></svg>',
  '<svg><path xlink:href="https://example.com"/></svg>',
  '<svg><rect fill="url(https://example.com/a)"/></svg>',
  "<svg><title>&lt;script&gt;</title></svg>",
  "<svg><!-- note --></svg>",
])("refuses anything that can act, load or hide: %s", (markup) => {
  expect(isStaticMarkup(markup)).toBe(false);
});
