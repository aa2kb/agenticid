import { invalidField } from "../invalid-field";
import { LOCATION_MAX, NOTES_MAX, TITLE_MAX } from "./rules";

type TextRule = { field: string; max: number };

const LAYOUT = /[\t\n\r]/g;
/** The characters below the space; U+007F to U+009F stay allowed. */
const CONTROL = /(?![\u{7F}-\u{9F}])\p{Cc}/u;

const hasControls = (text: string): boolean => CONTROL.test(text.replaceAll(LAYOUT, ""));

function cleanText(raw: string, { field, max }: TextRule): string {
  const text = raw.trim();
  if (text.length > max) throw invalidField(field, `At most ${max} characters`);
  if (hasControls(text)) throw invalidField(field, "No control characters");
  return text;
}

function cleanOneLine(raw: string, rule: TextRule): string {
  const text = cleanText(raw, rule);
  if (/[\r\n]/.test(text)) throw invalidField(rule.field, "No line breaks");
  return text;
}

/** An event's texts as they are stored; each gives a 400 that names its field. */
export const cleanEventText = {
  title: (raw: string): string => {
    if (!raw.trim()) throw invalidField("title", "Enter a title");
    return cleanOneLine(raw, { field: "title", max: TITLE_MAX });
  },
  notes: (raw: string): string => cleanText(raw, { field: "notes", max: NOTES_MAX }),
  location: (raw: string): string => cleanOneLine(raw, { field: "location", max: LOCATION_MAX }),
} as const;
