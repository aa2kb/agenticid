import { drawFields } from "./draw-fields";
import type { Field } from "./draw-fields";

type Card = {
  heading: string;
  fields: readonly Field[];
  /** How wide the labels are, when it is not the usual width. */
  width?: number;
  /** A longer text under the fields, such as a description. */
  text?: string;
};

/** Draws one thing for a person: its name, its fields and its longer text. */
export function drawCard({ heading, fields, width, text = "" }: Card): string {
  const paragraph = text === "" ? "" : `\n${text}\n`;
  return `${heading}\n${drawFields(fields, width)}${paragraph}`;
}
