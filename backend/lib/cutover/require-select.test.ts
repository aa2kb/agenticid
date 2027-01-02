import { expect, it } from "vitest";

import { requireSelect } from "./require-select";

const refusal = { status: 503, code: "temporarily_read_only" };

it.each(["select 1", '  SELECT "id" from "users" where "email" = $1'])("allows %j", (text) => {
  expect(() => {
    requireSelect(text);
  }).not.toThrow();
});

it.each([
  "",
  "update users set email = $1",
  "with changed as (delete from users returning *) select * from changed",
  "select 1; select 2",
  "select 1 -- more",
  "select /* more */ 1",
  "select 1 into copy",
  "select set_config('role', 'admin', false)",
])("refuses %j", (text) => {
  expect(() => {
    requireSelect(text);
  }).toThrow(expect.objectContaining(refusal));
});
