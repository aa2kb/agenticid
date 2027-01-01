import { z } from "zod";

/** The parts of a JSON Schema that the API's own description uses. */
export type Schema = {
  $ref?: string | undefined;
  type?: string | string[] | undefined;
  enum?: (string | number | boolean | null)[] | undefined;
  properties?: Record<string, Schema> | undefined;
  required?: string[] | undefined;
  additionalProperties?: boolean | Schema | undefined;
  items?: Schema | undefined;
  anyOf?: Schema[] | undefined;
  oneOf?: Schema[] | undefined;
  allOf?: Schema[] | undefined;
};

const schema: z.ZodType<Schema> = z.lazy(() =>
  z.object({
    $ref: z.string().optional(),
    type: z.union([z.string(), z.array(z.string())]).optional(),
    enum: z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    properties: z.record(z.string(), schema).optional(),
    required: z.array(z.string()).optional(),
    additionalProperties: z.union([z.boolean(), schema]).optional(),
    items: schema.optional(),
    anyOf: z.array(schema).optional(),
    oneOf: z.array(schema).optional(),
    allOf: z.array(schema).optional(),
  }),
);

const content = z.object({
  content: z.record(z.string(), z.object({ schema: schema.optional() })).optional(),
});

const operation = z.object({
  parameters: z
    .array(z.object({ in: z.string(), name: z.string(), required: z.boolean().optional(), schema }))
    .default([]),
  requestBody: content.optional(),
  responses: z.record(z.string(), content),
});

/** One operation of the API: what it takes and what it answers. */
export type Operation = z.output<typeof operation>;

/** The API's OpenAPI description, as far as the types need it. */
export const openApiDocument = z.object({
  components: z.object({ schemas: z.record(z.string(), schema) }),
  paths: z.record(z.string(), z.record(z.string(), operation)),
});

/** The checked API description. */
export type OpenApiDocument = z.output<typeof openApiDocument>;
