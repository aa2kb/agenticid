import { describe, expect, it } from "vitest";

import { htmlToText } from "./html-text";

describe("htmlToText", () => {
  it("keeps the words and the paragraphs", async () => {
    const html =
      "<!DOCTYPE html><html><head><title>T</title></head><body><h1>Hi\n  there</h1><p>One &amp; two<br>three&nbsp;four</p><table><tr><td>A</td><td>B</td></tr></table></body></html>";
    expect(await htmlToText(html)).toBe("Hi there\n\nOne & two\nthree four\n\nA B");
  });

  it("drops scripts, styles, frames, comments and every attribute", async () => {
    const html = [
      "<style>p{color:red}</style><script>alert(1)</script><!-- hidden -->",
      '<p onclick="steal()">Pay <a href="javascript:alert(2)">here</a></p>',
      '<img src="https://tracker.example/pixel.png" onerror="alert(3)" alt="x"><iframe src="https://evil.example">inner</iframe>',
      "<noscript>no</noscript><template>later</template>",
    ].join("");
    expect(await htmlToText(html)).toBe("Pay here");
  });

  it("returns encoded markup as plain characters, for display as text only", async () => {
    expect(await htmlToText("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>")).toBe(
      "<script>alert(1)</script>",
    );
  });

  it("gives nothing for nothing", async () => {
    expect(await htmlToText("")).toBe("");
  });
});
