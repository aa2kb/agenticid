import type { Schema } from "./document.ts";

const plainTypes: Readonly<Record<string, string>> = {
  string: "string",
  number: "number",
  integer: "number",
  boolean: "boolean",
  null: "null",
};

const writeUnionType = (schemas: readonly Schema[], sign: "|" | "&"): string =>
  `(${schemas.map((schema) => writeType(schema)).join(` ${sign} `)})`;

function writeObjectType({ properties = {}, required = [], additionalProperties }: Schema): string {
  const fields = Object.entries(properties).map(
    ([name, field]) =>
      `${JSON.stringify(name)}${required.includes(name) ? "" : "?"}: ${writeType(field)}`,
  );
  if (fields.length > 0) return `{ ${fields.join("; ")} }`;
  return typeof additionalProperties === "object"
    ? `Record<string, ${writeType(additionalProperties)}>`
    : "Record<string, unknown>";
}

function writeNamedType(name: string, schema: Schema): string {
  if (name === "object") return writeObjectType(schema);
  if (name === "array") return `${writeType(schema.items ?? {})}[]`;
  return plainTypes[name] ?? "unknown";
}

/** Writes a JSON Schema as the TypeScript type of the values it allows. */
export function writeType(schema: Schema): string {
  const { $ref, allOf, type } = schema;
  const choices = schema.anyOf ?? schema.oneOf;
  if ($ref !== undefined) return $ref.replace("#/components/schemas/", "");
  if (schema.enum) return `(${schema.enum.map((value) => JSON.stringify(value)).join(" | ")})`;
  if (choices) return writeUnionType(choices, "|");
  if (allOf) return writeUnionType(allOf, "&");
  if (type === undefined) return "unknown";
  if (typeof type === "string") return writeNamedType(type, schema);
  return `(${type.map((name) => writeNamedType(name, schema)).join(" | ")})`;
}
