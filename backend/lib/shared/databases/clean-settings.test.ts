import { expect, it } from "vitest";

import { cleanSettings } from "./clean-settings";
import type { FieldType } from "./field-types";

const DECIMAL_TEXT = 'must be a decimal written as text, like "0.00"';
const OPTION_KEY = 'must use lower case letters, digits, "-" and "_" (up to 40 characters)';
const MIN_ABOVE_MAX = "min cannot be above max";

it.each<[FieldType, unknown, object]>([
  ["short_text", undefined, { maxLength: 255 }],
  ["long_text", { maxLength: null }, { maxLength: 100_000 }],
  ["integer", { min: 0, max: 0 }, { min: 0, max: 0 }],
  ["integer", null, {}],
  ["decimal", {}, { precision: 18, scale: 2 }],
  ["decimal", { precision: 1 }, { precision: 1, scale: 1 }],
  [
    "decimal",
    { precision: 4, scale: 2, min: "-1.5", max: "2" },
    { precision: 4, scale: 2, min: -150, max: 200 },
  ],
  ["email", {}, {}],
  [
    "single_select",
    { options: [" On hold ", { key: "a", label: " A " }, { key: "b" }] },
    {
      options: [
        { key: "on-hold", label: "On hold" },
        { key: "a", label: "A" },
        { key: "b", label: "b" },
      ],
    },
  ],
  ["relation", { table: "orders" }, { table: "orders" }],
])("completes the settings of a %s field from %j", (type, raw, settings) => {
  expect(cleanSettings(type, raw)).toEqual({ ok: true, settings });
});

it.each<[FieldType, unknown, string]>([
  ["email", [], "settings must be an object"],
  ["email", "x", "settings must be an object"],
  ["email", { min: 1 }, "min is not a setting of Email fields"],
  ["short_text", { maxLength: 256 }, "maxLength must be a whole number from 1 to 255"],
  ["integer", { min: 1.5 }, `min must be a whole number from ${-(2 ** 53 - 1)} to ${2 ** 53 - 1}`],
  ["integer", { max: "1" }, `max must be a whole number from ${-(2 ** 53 - 1)} to ${2 ** 53 - 1}`],
  ["integer", { min: 2, max: 1 }, MIN_ABOVE_MAX],
  ["decimal", { precision: 19 }, "precision must be a whole number from 1 to 18"],
  ["decimal", { scale: -1 }, "scale must be a whole number from 0 to 18"],
  ["decimal", { precision: 2, scale: 3 }, "scale cannot be above precision"],
  ["decimal", { min: 1 }, `min ${DECIMAL_TEXT}`],
  ["decimal", { max: 1 }, `max ${DECIMAL_TEXT}`],
  ["decimal", { max: "1.555" }, "max: has more than 2 decimal places"],
  ["decimal", { min: "2", max: "1" }, MIN_ABOVE_MAX],
  ["single_select", {}, "options needs at least one option"],
  ["single_select", { options: [] }, "options needs at least one option"],
  [
    "single_select",
    { options: Array.from({ length: 51 }, (_, index) => `a${index}`) },
    "A select can have up to 50 options",
  ],
  ["single_select", { options: [null] }, `Option key "" ${OPTION_KEY}`],
  ["single_select", { options: [{ key: "A" }] }, `Option key "A" ${OPTION_KEY}`],
  [
    "single_select",
    { options: [{ key: "a", label: "a".repeat(81) }] },
    "Option labels can have up to 80 characters",
  ],
  ["single_select", { options: ["a", "A"] }, 'Option key "a" is used twice'],
  ["relation", {}, "table: Give the table"],
])("refuses for a %s field the settings %j", (type, raw, message) => {
  expect(cleanSettings(type, raw)).toEqual({ ok: false, message });
});
