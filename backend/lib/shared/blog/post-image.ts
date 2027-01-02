import { isRecord } from "../is-record";
import type { BlogImage } from "./blog-post";
import { optionalText } from "./optional-text";
import type { FrontMatter } from "./read-front-matter";
import { requiredText } from "./required-text";

function imageSource(image: unknown): unknown {
  if (typeof image === "string") return image;
  return isRecord(image) ? image.src : undefined;
}

/** The image of a post, when it has one. Throws when its address or its description is missing. */
export function postImage(front: FrontMatter): BlogImage | undefined {
  const { image } = front.data;
  const hasImage = Boolean(image);
  if (!hasImage) return undefined;
  return {
    src: requiredText({ file: front.file, data: { image: imageSource(image) } }, "image"),
    alt: requiredText(front, "imageAlt"),
    credit: optionalText(front, "imageCredit") || undefined,
    creditUrl: optionalText(front, "imageCreditUrl") || undefined,
  };
}
