import { expect, it } from "vitest";

import type { BlogImage } from "./blog-post";
import { postImage } from "./post-image";

const image = (data: Record<string, unknown>): BlogImage | undefined =>
  postImage({ file: "x.md", data });

it("reads an image written as an address or with its own settings", () => {
  const credits = { imageAlt: "A mailbox", imageCredit: "Sam", imageCreditUrl: "https://x.test" };
  const read = { src: "/a.jpg", alt: "A mailbox", credit: "Sam", creditUrl: "https://x.test" };
  expect(image({ image: "/a.jpg", ...credits })).toEqual(read);
  expect(image({ image: { src: "/a.jpg" }, ...credits })).toEqual(read);
});

it("is undefined when the post has no image", () => {
  expect(image({ imageAlt: "A mailbox" })).toBeUndefined();
  expect(image({ image: "" })).toBeUndefined();
});

it("refuses an image without an address or without a description", () => {
  const missing = 'x.md: front matter "image" is missing';
  expect(() => image({ image: {}, imageAlt: "A mailbox" })).toThrow(missing);
  expect(() => image({ image: 5, imageAlt: "A mailbox" })).toThrow(missing);
  expect(() => image({ image: "/a.jpg" })).toThrow('x.md: front matter "imageAlt" is missing');
});
