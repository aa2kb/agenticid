import type { Operations } from "@/lib/api/operations";

/** The method and path of an API operation, such as `GET /v1/teams/{id}`. */
export type OperationName = keyof Operations;

/** What may be sent for a value. The API itself refuses a wrong choice, so any text is allowed for one. */
type Sent<Value> = Value extends string
  ? string
  : Value extends readonly (infer Item)[]
    ? readonly Sent<Item>[]
    : Value extends object
      ? { [Key in keyof Value]: Sent<Value[Key]> | LeftOut<Value, Key> }
      : Value;

/** An optional field may also be undefined: it is then not sent. */
type LeftOut<Value, Key extends keyof Value> =
  Partial<Pick<Value, Key>> extends Pick<Value, Key> ? undefined : never;

type Part<Name extends string, Value> = [Value] extends [undefined]
  ? unknown
  : Partial<Value> extends Value
    ? Partial<Record<Name, Sent<Value>>>
    : Record<Name, Sent<Value>>;

/** The input of any operation, as it is sent. */
export type PlainInput = {
  path?: object;
  query?: object;
  body?: unknown;
  /** A file to send as the body. */
  bytes?: Uint8Array;
  /** Another key than the one in use. Null sends none: a guest's private link is its own permission. */
  key?: string | null;
};

/** What an operation takes. */
export type OperationInput<Name extends OperationName> = PlainInput &
  Part<"path", Operations[Name]["path"]> &
  Part<"query", Operations[Name]["query"]> &
  Part<"body", Operations[Name]["body"]>;

/** What an operation answers. */
export type OperationAnswer<Name extends OperationName> = Operations[Name]["answer"];

/** The body an operation takes. */
export type OperationBody<Name extends OperationName> = Sent<Operations[Name]["body"]>;
