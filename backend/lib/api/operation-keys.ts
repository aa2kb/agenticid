import { HTTP_METHODS } from "./http-methods";

/** Every operation of an OpenAPI document as `METHOD /path`. */
export const operationKeys = ({ paths = {} }: { paths?: Record<string, object> }): string[] =>
  Object.entries(paths).flatMap(([path, item]) =>
    Object.keys(item)
      .filter((method) => HTTP_METHODS.has(method))
      .map((method) => `${method.toUpperCase()} ${path}`),
  );
