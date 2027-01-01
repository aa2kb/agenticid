#!/usr/bin/env node

// cli/src/bin.ts
import { constants } from "node:fs";
import { open, chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";

// backend/lib/shared/is-record.ts
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

// backend/lib/shared/parse-json.ts
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return void 0;
    throw error;
  }
}

// backend/lib/shared/json-object.ts
function jsonObject(text) {
  const value = parseJson(text);
  return isRecord(value) ? value : {};
}

// cli/src/types.ts
var CliError = class extends Error {
  code;
  exit;
  cooldown;
  constructor(code, message, exit, cooldown) {
    super(message);
    this.code = code;
    this.exit = exit;
    this.cooldown = cooldown;
  }
};
var EXIT = { ok: 0, usage: 1, signIn: 2, refused: 3, network: 4 };

// cli/src/api-refusal.ts
var TOO_MANY_REQUESTS = 429;
var SIGNED_OUT = 401;
function cooldownOf(response, body) {
  const { nextAllowedAt, serverTime } = body;
  if (response.status !== TOO_MANY_REQUESTS) return void 0;
  if (typeof nextAllowedAt !== "string" || typeof serverTime !== "string") return void 0;
  return { nextAllowedAt, serverTime, retryAfter: Number(response.headers.get("retry-after")) };
}
async function apiRefusal(response) {
  const body = jsonObject(await response.text());
  const { code, message } = isRecord(body.error) ? body.error : {};
  const own = typeof code === "string" && typeof message === "string" && code !== "" && message !== "";
  return new CliError(
    own ? code : `http_${response.status}`,
    own ? message : `The API answered ${response.status}`,
    response.status === SIGNED_OUT ? EXIT.signIn : EXIT.refused,
    cooldownOf(response, body)
  );
}

// cli/src/args.ts
var GLOBAL_FLAGS = [
  { name: "json", type: "boolean", description: "Print JSON (the default when output is piped)" },
  {
    name: "workspace",
    type: "string",
    description: "Which workspace in ~/.agenticid/config.yaml (overrides AGENTICID_WORKSPACE, current .agenticid and default_workspace)"
  },
  {
    name: "agent",
    type: "string",
    description: "Act as this agent ID, with its saved key (overrides AGENTICID_AGENT, current .agenticid and default_agent; without one, the workspace's main key)"
  },
  {
    name: "profile",
    type: "string",
    description: "Same as --workspace (its older name); use it on commands with their own --workspace"
  },
  {
    name: "api-url",
    type: "string",
    description: "API address (default: https://app.agenticid.cloud, or AGENTICID_API_URL)"
  },
  { name: "help", type: "boolean", short: "h", description: "Show help for this command" }
];
var globalFlags = (own) => GLOBAL_FLAGS.filter((g) => !own.some((f) => f.name === g.name));
var usage = (message) => new CliError("usage", message, EXIT.usage);
function parseArgs(args, flags) {
  const known = new Map(flags.map((f) => [f.name, f]));
  const shorts = new Map(flags.filter((f) => f.short).map((f) => [f.short, f]));
  const parsed = { positionals: [], flags: {} };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--") {
      parsed.positionals.push(...args.slice(i + 1));
      break;
    }
    let flag;
    let inline;
    let negated = false;
    if (arg.startsWith("--")) {
      const [rawName, ...rest] = arg.slice(2).split("=");
      let name = rawName;
      if (rest.length > 0) inline = rest.join("=");
      if (!known.has(name) && name.startsWith("no-") && known.get(name.slice(3))?.type === "boolean") {
        name = name.slice(3);
        negated = true;
      }
      flag = known.get(name);
      if (!flag) throw usage(`Unknown flag --${rawName}`);
    } else if (arg.length === 2 && arg.startsWith("-") && !/^-\d/.test(arg)) {
      flag = shorts.get(arg.slice(1));
      if (!flag) throw usage(`Unknown flag ${arg}`);
    } else {
      parsed.positionals.push(arg);
      continue;
    }
    if (flag.type === "boolean") {
      if (inline !== void 0 && !["true", "false"].includes(inline)) {
        throw usage(`--${flag.name} takes no value`);
      }
      parsed.flags[flag.name] = negated ? false : inline !== "false";
      continue;
    }
    const value = inline ?? args[++i];
    if (value === void 0 || inline === void 0 && value.startsWith("--")) {
      throw usage(`--${flag.name} needs a value`);
    }
    if (flag.type === "number") {
      const n = Number(value);
      if (!Number.isFinite(n) || !Number.isInteger(n)) {
        throw usage(`--${flag.name} must be a whole number`);
      }
      parsed.flags[flag.name] = n;
    } else if (flag.type === "list") {
      const list2 = parsed.flags[flag.name] ?? [];
      parsed.flags[flag.name] = [
        ...list2,
        ...value.split(",").map((s) => s.trim()).filter(Boolean)
      ];
    } else if (flag.type === "repeat") {
      parsed.flags[flag.name] = [
        ...parsed.flags[flag.name] ?? [],
        value
      ];
    } else {
      parsed.flags[flag.name] = value;
    }
  }
  return parsed;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/identity.js
var ALIAS = /* @__PURE__ */ Symbol.for("yaml.alias");
var DOC = /* @__PURE__ */ Symbol.for("yaml.document");
var MAP = /* @__PURE__ */ Symbol.for("yaml.map");
var PAIR = /* @__PURE__ */ Symbol.for("yaml.pair");
var SCALAR = /* @__PURE__ */ Symbol.for("yaml.scalar");
var SEQ = /* @__PURE__ */ Symbol.for("yaml.seq");
var NODE_TYPE = /* @__PURE__ */ Symbol.for("yaml.node.type");
var isAlias = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
var isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
var isMap = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
var isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
var isScalar = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
var isSeq = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
function isCollection(node) {
  if (node && typeof node === "object")
    switch (node[NODE_TYPE]) {
      case MAP:
      case SEQ:
        return true;
    }
  return false;
}
function isNode(node) {
  if (node && typeof node === "object")
    switch (node[NODE_TYPE]) {
      case ALIAS:
      case MAP:
      case SCALAR:
      case SEQ:
        return true;
    }
  return false;
}
var hasAnchor = (node) => (isScalar(node) || isCollection(node)) && !!node.anchor;

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/visit.js
var BREAK = /* @__PURE__ */ Symbol("break visit");
var SKIP = /* @__PURE__ */ Symbol("skip children");
var REMOVE = /* @__PURE__ */ Symbol("remove node");
function visit(node, visitor) {
  const visitor_ = initVisitor(visitor);
  if (isDocument(node)) {
    const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
    if (cd === REMOVE)
      node.contents = null;
  } else
    visit_(null, node, visitor_, Object.freeze([]));
}
visit.BREAK = BREAK;
visit.SKIP = SKIP;
visit.REMOVE = REMOVE;
function visit_(key, node, visitor, path) {
  const ctrl = callVisitor(key, node, visitor, path);
  if (isNode(ctrl) || isPair(ctrl)) {
    replaceNode(key, path, ctrl);
    return visit_(key, ctrl, visitor, path);
  }
  if (typeof ctrl !== "symbol") {
    if (isCollection(node)) {
      path = Object.freeze(path.concat(node));
      for (let i = 0; i < node.items.length; ++i) {
        const ci = visit_(i, node.items[i], visitor, path);
        if (typeof ci === "number")
          i = ci - 1;
        else if (ci === BREAK)
          return BREAK;
        else if (ci === REMOVE) {
          node.items.splice(i, 1);
          i -= 1;
        }
      }
    } else if (isPair(node)) {
      path = Object.freeze(path.concat(node));
      const ck = visit_("key", node.key, visitor, path);
      if (ck === BREAK)
        return BREAK;
      else if (ck === REMOVE)
        node.key = null;
      const cv = visit_("value", node.value, visitor, path);
      if (cv === BREAK)
        return BREAK;
      else if (cv === REMOVE)
        node.value = null;
    }
  }
  return ctrl;
}
async function visitAsync(node, visitor) {
  const visitor_ = initVisitor(visitor);
  if (isDocument(node)) {
    const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
    if (cd === REMOVE)
      node.contents = null;
  } else
    await visitAsync_(null, node, visitor_, Object.freeze([]));
}
visitAsync.BREAK = BREAK;
visitAsync.SKIP = SKIP;
visitAsync.REMOVE = REMOVE;
async function visitAsync_(key, node, visitor, path) {
  const ctrl = await callVisitor(key, node, visitor, path);
  if (isNode(ctrl) || isPair(ctrl)) {
    replaceNode(key, path, ctrl);
    return visitAsync_(key, ctrl, visitor, path);
  }
  if (typeof ctrl !== "symbol") {
    if (isCollection(node)) {
      path = Object.freeze(path.concat(node));
      for (let i = 0; i < node.items.length; ++i) {
        const ci = await visitAsync_(i, node.items[i], visitor, path);
        if (typeof ci === "number")
          i = ci - 1;
        else if (ci === BREAK)
          return BREAK;
        else if (ci === REMOVE) {
          node.items.splice(i, 1);
          i -= 1;
        }
      }
    } else if (isPair(node)) {
      path = Object.freeze(path.concat(node));
      const ck = await visitAsync_("key", node.key, visitor, path);
      if (ck === BREAK)
        return BREAK;
      else if (ck === REMOVE)
        node.key = null;
      const cv = await visitAsync_("value", node.value, visitor, path);
      if (cv === BREAK)
        return BREAK;
      else if (cv === REMOVE)
        node.value = null;
    }
  }
  return ctrl;
}
function initVisitor(visitor) {
  if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
    return Object.assign({
      Alias: visitor.Node,
      Map: visitor.Node,
      Scalar: visitor.Node,
      Seq: visitor.Node
    }, visitor.Value && {
      Map: visitor.Value,
      Scalar: visitor.Value,
      Seq: visitor.Value
    }, visitor.Collection && {
      Map: visitor.Collection,
      Seq: visitor.Collection
    }, visitor);
  }
  return visitor;
}
function callVisitor(key, node, visitor, path) {
  if (typeof visitor === "function")
    return visitor(key, node, path);
  if (isMap(node))
    return visitor.Map?.(key, node, path);
  if (isSeq(node))
    return visitor.Seq?.(key, node, path);
  if (isPair(node))
    return visitor.Pair?.(key, node, path);
  if (isScalar(node))
    return visitor.Scalar?.(key, node, path);
  if (isAlias(node))
    return visitor.Alias?.(key, node, path);
  return void 0;
}
function replaceNode(key, path, node) {
  const parent = path[path.length - 1];
  if (isCollection(parent)) {
    parent.items[key] = node;
  } else if (isPair(parent)) {
    if (key === "key")
      parent.key = node;
    else
      parent.value = node;
  } else if (isDocument(parent)) {
    parent.contents = node;
  } else {
    const pt = isAlias(parent) ? "alias" : "scalar";
    throw new Error(`Cannot replace node with ${pt} parent`);
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/directives.js
var escapeChars = {
  "!": "%21",
  ",": "%2C",
  "[": "%5B",
  "]": "%5D",
  "{": "%7B",
  "}": "%7D"
};
var escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);
var Directives = class _Directives {
  constructor(yaml, tags) {
    this.docStart = null;
    this.docEnd = false;
    this.yaml = Object.assign({}, _Directives.defaultYaml, yaml);
    this.tags = Object.assign({}, _Directives.defaultTags, tags);
  }
  clone() {
    const copy = new _Directives(this.yaml, this.tags);
    copy.docStart = this.docStart;
    return copy;
  }
  /**
   * During parsing, get a Directives instance for the current document and
   * update the stream state according to the current version's spec.
   */
  atDocument() {
    const res = new _Directives(this.yaml, this.tags);
    switch (this.yaml.version) {
      case "1.1":
        this.atNextDocument = true;
        break;
      case "1.2":
        this.atNextDocument = false;
        this.yaml = {
          explicit: _Directives.defaultYaml.explicit,
          version: "1.2"
        };
        this.tags = Object.assign({}, _Directives.defaultTags);
        break;
    }
    return res;
  }
  /**
   * @param onError - May be called even if the action was successful
   * @returns `true` on success
   */
  add(line, onError) {
    if (this.atNextDocument) {
      this.yaml = { explicit: _Directives.defaultYaml.explicit, version: "1.1" };
      this.tags = Object.assign({}, _Directives.defaultTags);
      this.atNextDocument = false;
    }
    const parts = line.trim().split(/[ \t]+/);
    const name = parts.shift();
    switch (name) {
      case "%TAG": {
        if (parts.length !== 2) {
          onError(0, "%TAG directive should contain exactly two parts");
          if (parts.length < 2)
            return false;
        }
        const [handle, prefix] = parts;
        this.tags[handle] = prefix;
        return true;
      }
      case "%YAML": {
        this.yaml.explicit = true;
        if (parts.length !== 1) {
          onError(0, "%YAML directive should contain exactly one part");
          return false;
        }
        const [version] = parts;
        if (version === "1.1" || version === "1.2") {
          this.yaml.version = version;
          return true;
        } else {
          const isValid = /^\d+\.\d+$/.test(version);
          onError(6, `Unsupported YAML version ${version}`, isValid);
          return false;
        }
      }
      default:
        onError(0, `Unknown directive ${name}`, true);
        return false;
    }
  }
  /**
   * Resolves a tag, matching handles to those defined in %TAG directives.
   *
   * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
   *   `'!local'` tag, or `null` if unresolvable.
   */
  tagName(source, onError) {
    if (source === "!")
      return "!";
    if (source[0] !== "!") {
      onError(`Not a valid tag: ${source}`);
      return null;
    }
    if (source[1] === "<") {
      const verbatim = source.slice(2, -1);
      if (verbatim === "!" || verbatim === "!!") {
        onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
        return null;
      }
      if (source[source.length - 1] !== ">")
        onError("Verbatim tags must end with a >");
      return verbatim;
    }
    const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
    if (!suffix)
      onError(`The ${source} tag has no suffix`);
    const prefix = this.tags[handle];
    if (prefix) {
      try {
        return prefix + decodeURIComponent(suffix);
      } catch (error) {
        onError(String(error));
        return null;
      }
    }
    if (handle === "!")
      return source;
    onError(`Could not resolve tag: ${source}`);
    return null;
  }
  /**
   * Given a fully resolved tag, returns its printable string form,
   * taking into account current tag prefixes and defaults.
   */
  tagString(tag) {
    for (const [handle, prefix] of Object.entries(this.tags)) {
      if (tag.startsWith(prefix))
        return handle + escapeTagName(tag.substring(prefix.length));
    }
    return tag[0] === "!" ? tag : `!<${tag}>`;
  }
  toString(doc) {
    const lines6 = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
    const tagEntries = Object.entries(this.tags);
    let tagNames;
    if (doc && tagEntries.length > 0 && isNode(doc.contents)) {
      const tags = {};
      visit(doc.contents, (_key, node) => {
        if (isNode(node) && node.tag)
          tags[node.tag] = true;
      });
      tagNames = Object.keys(tags);
    } else
      tagNames = [];
    for (const [handle, prefix] of tagEntries) {
      if (handle === "!!" && prefix === "tag:yaml.org,2002:")
        continue;
      if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
        lines6.push(`%TAG ${handle} ${prefix}`);
    }
    return lines6.join("\n");
  }
};
Directives.defaultYaml = { explicit: false, version: "1.2" };
Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/anchors.js
function anchorIsValid(anchor) {
  if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
    const sa = JSON.stringify(anchor);
    const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
    throw new Error(msg);
  }
  return true;
}
function anchorNames(root) {
  const anchors = /* @__PURE__ */ new Set();
  visit(root, {
    Value(_key, node) {
      if (node.anchor)
        anchors.add(node.anchor);
    }
  });
  return anchors;
}
function findNewAnchor(prefix, exclude) {
  for (let i = 1; true; ++i) {
    const name = `${prefix}${i}`;
    if (!exclude.has(name))
      return name;
  }
}
function createNodeAnchors(doc, prefix) {
  const aliasObjects = [];
  const sourceObjects = /* @__PURE__ */ new Map();
  let prevAnchors = null;
  return {
    onAnchor: (source) => {
      aliasObjects.push(source);
      prevAnchors ?? (prevAnchors = anchorNames(doc));
      const anchor = findNewAnchor(prefix, prevAnchors);
      prevAnchors.add(anchor);
      return anchor;
    },
    /**
     * With circular references, the source node is only resolved after all
     * of its child nodes are. This is why anchors are set only after all of
     * the nodes have been created.
     */
    setAnchors: () => {
      for (const source of aliasObjects) {
        const ref = sourceObjects.get(source);
        if (typeof ref === "object" && ref.anchor && (isScalar(ref.node) || isCollection(ref.node))) {
          ref.node.anchor = ref.anchor;
        } else {
          const error = new Error("Failed to resolve repeated object (this should not happen)");
          error.source = source;
          throw error;
        }
      }
    },
    sourceObjects
  };
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/applyReviver.js
function applyReviver(reviver, obj, key, val) {
  if (val && typeof val === "object") {
    if (Array.isArray(val)) {
      for (let i = 0, len = val.length; i < len; ++i) {
        const v0 = val[i];
        const v1 = applyReviver(reviver, val, String(i), v0);
        if (v1 === void 0)
          delete val[i];
        else if (v1 !== v0)
          val[i] = v1;
      }
    } else if (val instanceof Map) {
      for (const k of Array.from(val.keys())) {
        const v0 = val.get(k);
        const v1 = applyReviver(reviver, val, k, v0);
        if (v1 === void 0)
          val.delete(k);
        else if (v1 !== v0)
          val.set(k, v1);
      }
    } else if (val instanceof Set) {
      for (const v0 of Array.from(val)) {
        const v1 = applyReviver(reviver, val, v0, v0);
        if (v1 === void 0)
          val.delete(v0);
        else if (v1 !== v0) {
          val.delete(v0);
          val.add(v1);
        }
      }
    } else {
      for (const [k, v0] of Object.entries(val)) {
        const v1 = applyReviver(reviver, val, k, v0);
        if (v1 === void 0)
          delete val[k];
        else if (v1 !== v0)
          val[k] = v1;
      }
    }
  }
  return reviver.call(obj, key, val);
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/toJS.js
function toJS(value, arg, ctx) {
  if (Array.isArray(value))
    return value.map((v, i) => toJS(v, String(i), ctx));
  if (value && typeof value.toJSON === "function") {
    if (!ctx || !hasAnchor(value))
      return value.toJSON(arg, ctx);
    const data = { aliasCount: 0, count: 1, res: void 0 };
    ctx.anchors.set(value, data);
    ctx.onCreate = (res2) => {
      data.res = res2;
      delete ctx.onCreate;
    };
    const res = value.toJSON(arg, ctx);
    if (ctx.onCreate)
      ctx.onCreate(res);
    return res;
  }
  if (typeof value === "bigint" && !ctx?.keep)
    return Number(value);
  return value;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Node.js
var NodeBase = class {
  constructor(type) {
    Object.defineProperty(this, NODE_TYPE, { value: type });
  }
  /** Create a copy of this node.  */
  clone() {
    const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
    if (this.range)
      copy.range = this.range.slice();
    return copy;
  }
  /** A plain JavaScript representation of this node. */
  toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
    if (!isDocument(doc))
      throw new TypeError("A document argument is required");
    const ctx = {
      anchors: /* @__PURE__ */ new Map(),
      doc,
      keep: true,
      mapAsMap: mapAsMap === true,
      mapKeyWarned: false,
      maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
    };
    const res = toJS(this, "", ctx);
    if (typeof onAnchor === "function")
      for (const { count, res: res2 } of ctx.anchors.values())
        onAnchor(res2, count);
    return typeof reviver === "function" ? applyReviver(reviver, { "": res }, "", res) : res;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Alias.js
var Alias = class extends NodeBase {
  constructor(source) {
    super(ALIAS);
    this.source = source;
    Object.defineProperty(this, "tag", {
      set() {
        throw new Error("Alias nodes cannot have tags");
      }
    });
  }
  /**
   * Resolve the value of this alias within `doc`, finding the last
   * instance of the `source` anchor before this node.
   */
  resolve(doc, ctx) {
    if (ctx?.maxAliasCount === 0)
      throw new ReferenceError("Alias resolution is disabled");
    let nodes;
    if (ctx?.aliasResolveCache) {
      nodes = ctx.aliasResolveCache;
    } else {
      nodes = [];
      visit(doc, {
        Node: (_key, node) => {
          if (isAlias(node) || hasAnchor(node))
            nodes.push(node);
        }
      });
      if (ctx)
        ctx.aliasResolveCache = nodes;
    }
    let found = void 0;
    for (const node of nodes) {
      if (node === this)
        break;
      if (node.anchor === this.source)
        found = node;
    }
    if (found && ctx) {
      const { anchors, doc: doc2, maxAliasCount } = ctx;
      let data = anchors.get(found);
      if (!data) {
        toJS(found, null, ctx);
        data = anchors.get(found);
      }
      if (data?.res === void 0) {
        const msg = "This should not happen: Alias anchor was not resolved?";
        throw new ReferenceError(msg);
      }
      if (maxAliasCount >= 0) {
        data.count += 1;
        if (data.aliasCount === 0)
          data.aliasCount = getAliasCount(doc2, found, anchors);
        if (data.count * data.aliasCount > maxAliasCount) {
          const msg = "Excessive alias count indicates a resource exhaustion attack";
          throw new ReferenceError(msg);
        }
      }
    }
    return found;
  }
  toJSON(_arg, ctx) {
    if (!ctx)
      return { source: this.source };
    const source = this.resolve(ctx.doc, ctx);
    if (!source) {
      const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
      throw new ReferenceError(msg);
    }
    return ctx.anchors.get(source).res;
  }
  toString(ctx, _onComment, _onChompKeep) {
    const src = `*${this.source}`;
    if (ctx) {
      anchorIsValid(this.source);
      if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
        const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
        throw new Error(msg);
      }
      if (ctx.implicitKey)
        return `${src} `;
    }
    return src;
  }
};
function getAliasCount(doc, node, anchors) {
  if (isAlias(node)) {
    const source = node.resolve(doc);
    const anchor = anchors && source && anchors.get(source);
    return anchor ? anchor.count * anchor.aliasCount : 0;
  } else if (isCollection(node)) {
    let count = 0;
    for (const item of node.items) {
      const c = getAliasCount(doc, item, anchors);
      if (c > count)
        count = c;
    }
    return count;
  } else if (isPair(node)) {
    const kc = getAliasCount(doc, node.key, anchors);
    const vc = getAliasCount(doc, node.value, anchors);
    return Math.max(kc, vc);
  }
  return 1;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Scalar.js
var isScalarValue = (value) => !value || typeof value !== "function" && typeof value !== "object";
var Scalar = class extends NodeBase {
  constructor(value) {
    super(SCALAR);
    this.value = value;
  }
  toJSON(arg, ctx) {
    return ctx?.keep ? this.value : toJS(this.value, arg, ctx);
  }
  toString() {
    return String(this.value);
  }
};
Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
Scalar.PLAIN = "PLAIN";
Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/createNode.js
var defaultTagPrefix = "tag:yaml.org,2002:";
function findTagObject(value, tagName, tags) {
  if (tagName) {
    const match = tags.filter((t) => t.tag === tagName);
    const tagObj = match.find((t) => !t.format) ?? match[0];
    if (!tagObj)
      throw new Error(`Tag ${tagName} not found`);
    return tagObj;
  }
  return tags.find((t) => t.identify?.(value) && !t.format);
}
function createNode(value, tagName, ctx) {
  if (isDocument(value))
    value = value.contents;
  if (isNode(value))
    return value;
  if (isPair(value)) {
    const map2 = ctx.schema[MAP].createNode?.(ctx.schema, null, ctx);
    map2.items.push(value);
    return map2;
  }
  if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
    value = value.valueOf();
  }
  const { aliasDuplicateObjects, onAnchor, onTagObj, schema: schema4, sourceObjects } = ctx;
  let ref = void 0;
  if (aliasDuplicateObjects && value && typeof value === "object") {
    ref = sourceObjects.get(value);
    if (ref) {
      ref.anchor ?? (ref.anchor = onAnchor(value));
      return new Alias(ref.anchor);
    } else {
      ref = { anchor: null, node: null };
      sourceObjects.set(value, ref);
    }
  }
  if (tagName?.startsWith("!!"))
    tagName = defaultTagPrefix + tagName.slice(2);
  let tagObj = findTagObject(value, tagName, schema4.tags);
  if (!tagObj) {
    if (value && typeof value.toJSON === "function") {
      value = value.toJSON();
    }
    if (!value || typeof value !== "object") {
      const node2 = new Scalar(value);
      if (ref)
        ref.node = node2;
      return node2;
    }
    tagObj = value instanceof Map ? schema4[MAP] : Symbol.iterator in Object(value) ? schema4[SEQ] : schema4[MAP];
  }
  if (onTagObj) {
    onTagObj(tagObj);
    delete ctx.onTagObj;
  }
  const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar(value);
  if (tagName)
    node.tag = tagName;
  else if (!tagObj.default)
    node.tag = tagObj.tag;
  if (ref)
    ref.node = node;
  return node;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Collection.js
function collectionFromPath(schema4, path, value) {
  let v = value;
  for (let i = path.length - 1; i >= 0; --i) {
    const k = path[i];
    if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
      const a = [];
      a[k] = v;
      v = a;
    } else {
      v = /* @__PURE__ */ new Map([[k, v]]);
    }
  }
  return createNode(v, void 0, {
    aliasDuplicateObjects: false,
    keepUndefined: false,
    onAnchor: () => {
      throw new Error("This should not happen, please report a bug.");
    },
    schema: schema4,
    sourceObjects: /* @__PURE__ */ new Map()
  });
}
var isEmptyPath = (path) => path == null || typeof path === "object" && !!path[Symbol.iterator]().next().done;
var Collection = class extends NodeBase {
  constructor(type, schema4) {
    super(type);
    Object.defineProperty(this, "schema", {
      value: schema4,
      configurable: true,
      enumerable: false,
      writable: true
    });
  }
  /**
   * Create a copy of this collection.
   *
   * @param schema - If defined, overwrites the original's schema
   */
  clone(schema4) {
    const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
    if (schema4)
      copy.schema = schema4;
    copy.items = copy.items.map((it) => isNode(it) || isPair(it) ? it.clone(schema4) : it);
    if (this.range)
      copy.range = this.range.slice();
    return copy;
  }
  /**
   * Adds a value to the collection. For `!!map` and `!!omap` the value must
   * be a Pair instance or a `{ key, value }` object, which may not have a key
   * that already exists in the map.
   */
  addIn(path, value) {
    if (isEmptyPath(path))
      this.add(value);
    else {
      const [key, ...rest] = path;
      const node = this.get(key, true);
      if (isCollection(node))
        node.addIn(rest, value);
      else if (node === void 0 && this.schema)
        this.set(key, collectionFromPath(this.schema, rest, value));
      else
        throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
    }
  }
  /**
   * Removes a value from the collection.
   * @returns `true` if the item was found and removed.
   */
  deleteIn(path) {
    const [key, ...rest] = path;
    if (rest.length === 0)
      return this.delete(key);
    const node = this.get(key, true);
    if (isCollection(node))
      return node.deleteIn(rest);
    else
      throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
  }
  /**
   * Returns item at `key`, or `undefined` if not found. By default unwraps
   * scalar values from their surrounding node; to disable set `keepScalar` to
   * `true` (collections are always returned intact).
   */
  getIn(path, keepScalar) {
    const [key, ...rest] = path;
    const node = this.get(key, true);
    if (rest.length === 0)
      return !keepScalar && isScalar(node) ? node.value : node;
    else
      return isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
  }
  hasAllNullValues(allowScalar) {
    return this.items.every((node) => {
      if (!isPair(node))
        return false;
      const n = node.value;
      return n == null || allowScalar && isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
    });
  }
  /**
   * Checks if the collection includes a value with the key `key`.
   */
  hasIn(path) {
    const [key, ...rest] = path;
    if (rest.length === 0)
      return this.has(key);
    const node = this.get(key, true);
    return isCollection(node) ? node.hasIn(rest) : false;
  }
  /**
   * Sets a value in this collection. For `!!set`, `value` needs to be a
   * boolean to add/remove the item from the set.
   */
  setIn(path, value) {
    const [key, ...rest] = path;
    if (rest.length === 0) {
      this.set(key, value);
    } else {
      const node = this.get(key, true);
      if (isCollection(node))
        node.setIn(rest, value);
      else if (node === void 0 && this.schema)
        this.set(key, collectionFromPath(this.schema, rest, value));
      else
        throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
    }
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyComment.js
var stringifyComment = (str2) => str2.replace(/^(?!$)(?: $)?/gm, "#");
function indentComment(comment, indent) {
  if (/^\n+$/.test(comment))
    return comment.substring(1);
  return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
}
var lineComment = (str2, indent, comment) => str2.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str2.endsWith(" ") ? "" : " ") + comment;

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/foldFlowLines.js
var FOLD_FLOW = "flow";
var FOLD_BLOCK = "block";
var FOLD_QUOTED = "quoted";
function foldFlowLines(text, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
  if (!lineWidth || lineWidth < 0)
    return text;
  if (lineWidth < minContentWidth)
    minContentWidth = 0;
  const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
  if (text.length <= endStep)
    return text;
  const folds = [];
  const escapedFolds = {};
  let end = lineWidth - indent.length;
  if (typeof indentAtStart === "number") {
    if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
      folds.push(0);
    else
      end = lineWidth - indentAtStart;
  }
  let split = void 0;
  let prev = void 0;
  let overflow = false;
  let i = -1;
  let escStart = -1;
  let escEnd = -1;
  if (mode === FOLD_BLOCK) {
    i = consumeMoreIndentedLines(text, i, indent.length);
    if (i !== -1)
      end = i + endStep;
  }
  for (let ch; ch = text[i += 1]; ) {
    if (mode === FOLD_QUOTED && ch === "\\") {
      escStart = i;
      switch (text[i + 1]) {
        case "x":
          i += 3;
          break;
        case "u":
          i += 5;
          break;
        case "U":
          i += 9;
          break;
        default:
          i += 1;
      }
      escEnd = i;
    }
    if (ch === "\n") {
      if (mode === FOLD_BLOCK)
        i = consumeMoreIndentedLines(text, i, indent.length);
      end = i + indent.length + endStep;
      split = void 0;
    } else {
      if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
        const next = text[i + 1];
        if (next && next !== " " && next !== "\n" && next !== "	")
          split = i;
      }
      if (i >= end) {
        if (split) {
          folds.push(split);
          end = split + endStep;
          split = void 0;
        } else if (mode === FOLD_QUOTED) {
          while (prev === " " || prev === "	") {
            prev = ch;
            ch = text[i += 1];
            overflow = true;
          }
          const j = i > escEnd + 1 ? i - 2 : escStart - 1;
          if (escapedFolds[j])
            return text;
          folds.push(j);
          escapedFolds[j] = true;
          end = j + endStep;
          split = void 0;
        } else {
          overflow = true;
        }
      }
    }
    prev = ch;
  }
  if (overflow && onOverflow)
    onOverflow();
  if (folds.length === 0)
    return text;
  if (onFold)
    onFold();
  let res = text.slice(0, folds[0]);
  for (let i2 = 0; i2 < folds.length; ++i2) {
    const fold = folds[i2];
    const end2 = folds[i2 + 1] || text.length;
    if (fold === 0)
      res = `
${indent}${text.slice(0, end2)}`;
    else {
      if (mode === FOLD_QUOTED && escapedFolds[fold])
        res += `${text[fold]}\\`;
      res += `
${indent}${text.slice(fold + 1, end2)}`;
    }
  }
  return res;
}
function consumeMoreIndentedLines(text, i, indent) {
  let end = i;
  let start = i + 1;
  let ch = text[start];
  while (ch === " " || ch === "	") {
    if (i < start + indent) {
      ch = text[++i];
    } else {
      do {
        ch = text[++i];
      } while (ch && ch !== "\n");
      end = i;
      start = i + 1;
      ch = text[start];
    }
  }
  return end;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyString.js
var getFoldOptions = (ctx, isBlock2) => ({
  indentAtStart: isBlock2 ? ctx.indent.length : ctx.indentAtStart,
  lineWidth: ctx.options.lineWidth,
  minContentWidth: ctx.options.minContentWidth
});
var containsDocumentMarker = (str2) => /^(%|---|\.\.\.)/m.test(str2);
function lineLengthOverLimit(str2, lineWidth, indentLength) {
  if (!lineWidth || lineWidth < 0)
    return false;
  const limit = lineWidth - indentLength;
  const strLen = str2.length;
  if (strLen <= limit)
    return false;
  for (let i = 0, start = 0; i < strLen; ++i) {
    if (str2[i] === "\n") {
      if (i - start > limit)
        return true;
      start = i + 1;
      if (strLen - start <= limit)
        return false;
    }
  }
  return true;
}
function doubleQuotedString(value, ctx) {
  const json = JSON.stringify(value);
  if (ctx.options.doubleQuotedAsJSON)
    return json;
  const { implicitKey } = ctx;
  const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
  const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
  let str2 = "";
  let start = 0;
  for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
    if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
      str2 += json.slice(start, i) + "\\ ";
      i += 1;
      start = i;
      ch = "\\";
    }
    if (ch === "\\")
      switch (json[i + 1]) {
        case "u":
          {
            str2 += json.slice(start, i);
            const code = json.substr(i + 2, 4);
            switch (code) {
              case "0000":
                str2 += "\\0";
                break;
              case "0007":
                str2 += "\\a";
                break;
              case "000b":
                str2 += "\\v";
                break;
              case "001b":
                str2 += "\\e";
                break;
              case "0085":
                str2 += "\\N";
                break;
              case "00a0":
                str2 += "\\_";
                break;
              case "2028":
                str2 += "\\L";
                break;
              case "2029":
                str2 += "\\P";
                break;
              default:
                if (code.substr(0, 2) === "00")
                  str2 += "\\x" + code.substr(2);
                else
                  str2 += json.substr(i, 6);
            }
            i += 5;
            start = i + 1;
          }
          break;
        case "n":
          if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
            i += 1;
          } else {
            str2 += json.slice(start, i) + "\n\n";
            while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
              str2 += "\n";
              i += 2;
            }
            str2 += indent;
            if (json[i + 2] === " ")
              str2 += "\\";
            i += 1;
            start = i + 1;
          }
          break;
        default:
          i += 1;
      }
  }
  str2 = start ? str2 + json.slice(start) : json;
  return implicitKey ? str2 : foldFlowLines(str2, indent, FOLD_QUOTED, getFoldOptions(ctx, false));
}
function singleQuotedString(value, ctx) {
  if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes("\n") || /[ \t]\n|\n[ \t]/.test(value))
    return doubleQuotedString(value, ctx);
  const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
  const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
  return ctx.implicitKey ? res : foldFlowLines(res, indent, FOLD_FLOW, getFoldOptions(ctx, false));
}
function quotedString(value, ctx) {
  const { singleQuote } = ctx.options;
  let qs;
  if (singleQuote === false)
    qs = doubleQuotedString;
  else {
    const hasDouble = value.includes('"');
    const hasSingle = value.includes("'");
    if (hasDouble && !hasSingle)
      qs = singleQuotedString;
    else if (hasSingle && !hasDouble)
      qs = doubleQuotedString;
    else
      qs = singleQuote ? singleQuotedString : doubleQuotedString;
  }
  return qs(value, ctx);
}
var blockEndNewlines;
try {
  blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
} catch {
  blockEndNewlines = /\n+(?!\n|$)/g;
}
function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
  const { blockQuote, commentString, lineWidth } = ctx.options;
  if (!blockQuote || /\n[\t ]+$/.test(value)) {
    return quotedString(value, ctx);
  }
  const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
  const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.BLOCK_FOLDED ? false : type === Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
  if (!value)
    return literal ? "|\n" : ">\n";
  let chomp;
  let endStart;
  for (endStart = value.length; endStart > 0; --endStart) {
    const ch = value[endStart - 1];
    if (ch !== "\n" && ch !== "	" && ch !== " ")
      break;
  }
  let end = value.substring(endStart);
  const endNlPos = end.indexOf("\n");
  if (endNlPos === -1) {
    chomp = "-";
  } else if (value === end || endNlPos !== end.length - 1) {
    chomp = "+";
    if (onChompKeep)
      onChompKeep();
  } else {
    chomp = "";
  }
  if (end) {
    value = value.slice(0, -end.length);
    if (end[end.length - 1] === "\n")
      end = end.slice(0, -1);
    end = end.replace(blockEndNewlines, `$&${indent}`);
  }
  let startWithSpace = false;
  let startEnd;
  let startNlPos = -1;
  for (startEnd = 0; startEnd < value.length; ++startEnd) {
    const ch = value[startEnd];
    if (ch === " ")
      startWithSpace = true;
    else if (ch === "\n")
      startNlPos = startEnd;
    else
      break;
  }
  let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
  if (start) {
    value = value.substring(start.length);
    start = start.replace(/\n+/g, `$&${indent}`);
  }
  const indentSize = indent ? "2" : "1";
  let header = (startWithSpace ? indentSize : "") + chomp;
  if (comment) {
    header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
    if (onComment)
      onComment();
  }
  if (!literal) {
    const foldedValue = value.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
    let literalFallback = false;
    const foldOptions = getFoldOptions(ctx, true);
    if (blockQuote !== "folded" && type !== Scalar.BLOCK_FOLDED) {
      foldOptions.onOverflow = () => {
        literalFallback = true;
      };
    }
    const body = foldFlowLines(`${start}${foldedValue}${end}`, indent, FOLD_BLOCK, foldOptions);
    if (!literalFallback)
      return `>${header}
${indent}${body}`;
  }
  value = value.replace(/\n+/g, `$&${indent}`);
  return `|${header}
${indent}${start}${value}${end}`;
}
function plainString(item, ctx, onComment, onChompKeep) {
  const { type, value } = item;
  const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
  if (implicitKey && value.includes("\n") || inFlow && /[[\]{},]/.test(value)) {
    return quotedString(value, ctx);
  }
  if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
    return implicitKey || inFlow || !value.includes("\n") ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
  }
  if (!implicitKey && !inFlow && type !== Scalar.PLAIN && value.includes("\n")) {
    return blockString(item, ctx, onComment, onChompKeep);
  }
  if (containsDocumentMarker(value)) {
    if (indent === "") {
      ctx.forceBlockIndent = true;
      return blockString(item, ctx, onComment, onChompKeep);
    } else if (implicitKey && indent === indentStep) {
      return quotedString(value, ctx);
    }
  }
  const str2 = value.replace(/\n+/g, `$&
${indent}`);
  if (actualString) {
    const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str2);
    const { compat, tags } = ctx.doc.schema;
    if (tags.some(test) || compat?.some(test))
      return quotedString(value, ctx);
  }
  return implicitKey ? str2 : foldFlowLines(str2, indent, FOLD_FLOW, getFoldOptions(ctx, false));
}
function stringifyString(item, ctx, onComment, onChompKeep) {
  const { implicitKey, inFlow } = ctx;
  const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
  let { type } = item;
  if (type !== Scalar.QUOTE_DOUBLE) {
    if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
      type = Scalar.QUOTE_DOUBLE;
  }
  const _stringify = (_type) => {
    switch (_type) {
      case Scalar.BLOCK_FOLDED:
      case Scalar.BLOCK_LITERAL:
        return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
      case Scalar.QUOTE_DOUBLE:
        return doubleQuotedString(ss.value, ctx);
      case Scalar.QUOTE_SINGLE:
        return singleQuotedString(ss.value, ctx);
      case Scalar.PLAIN:
        return plainString(ss, ctx, onComment, onChompKeep);
      default:
        return null;
    }
  };
  let res = _stringify(type);
  if (res === null) {
    const { defaultKeyType, defaultStringType } = ctx.options;
    const t = implicitKey && defaultKeyType || defaultStringType;
    res = _stringify(t);
    if (res === null)
      throw new Error(`Unsupported default string type ${t}`);
  }
  return res;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringify.js
function createStringifyContext(doc, options) {
  const opt = Object.assign({
    blockQuote: true,
    commentString: stringifyComment,
    defaultKeyType: null,
    defaultStringType: "PLAIN",
    directives: null,
    doubleQuotedAsJSON: false,
    doubleQuotedMinMultiLineLength: 40,
    falseStr: "false",
    flowCollectionPadding: true,
    indentSeq: true,
    lineWidth: 80,
    minContentWidth: 20,
    nullStr: "null",
    simpleKeys: false,
    singleQuote: null,
    trailingComma: false,
    trueStr: "true",
    verifyAliasOrder: true
  }, doc.schema.toStringOptions, options);
  let inFlow;
  switch (opt.collectionStyle) {
    case "block":
      inFlow = false;
      break;
    case "flow":
      inFlow = true;
      break;
    default:
      inFlow = null;
  }
  return {
    anchors: /* @__PURE__ */ new Set(),
    doc,
    flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
    indent: "",
    indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
    inFlow,
    options: opt
  };
}
function getTagObject(tags, item) {
  if (item.tag) {
    const match = tags.filter((t) => t.tag === item.tag);
    if (match.length > 0)
      return match.find((t) => t.format === item.format) ?? match[0];
  }
  let tagObj = void 0;
  let obj;
  if (isScalar(item)) {
    obj = item.value;
    let match = tags.filter((t) => t.identify?.(obj));
    if (match.length > 1) {
      const testMatch = match.filter((t) => t.test);
      if (testMatch.length > 0)
        match = testMatch;
    }
    tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
  } else {
    obj = item;
    tagObj = tags.find((t) => t.nodeClass && obj instanceof t.nodeClass);
  }
  if (!tagObj) {
    const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
    throw new Error(`Tag not resolved for ${name} value`);
  }
  return tagObj;
}
function stringifyProps(node, tagObj, { anchors, doc }) {
  if (!doc.directives)
    return "";
  const props = [];
  const anchor = (isScalar(node) || isCollection(node)) && node.anchor;
  if (anchor && anchorIsValid(anchor)) {
    anchors.add(anchor);
    props.push(`&${anchor}`);
  }
  const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
  if (tag)
    props.push(doc.directives.tagString(tag));
  return props.join(" ");
}
function stringify(item, ctx, onComment, onChompKeep) {
  if (isPair(item))
    return item.toString(ctx, onComment, onChompKeep);
  if (isAlias(item)) {
    if (ctx.doc.directives)
      return item.toString(ctx);
    if (ctx.resolvedAliases?.has(item)) {
      throw new TypeError(`Cannot stringify circular structure without alias nodes`);
    } else {
      if (ctx.resolvedAliases)
        ctx.resolvedAliases.add(item);
      else
        ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
      item = item.resolve(ctx.doc);
    }
  }
  let tagObj = void 0;
  const node = isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
  tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
  const props = stringifyProps(node, tagObj, ctx);
  if (props.length > 0)
    ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
  const str2 = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : isScalar(node) ? stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
  if (!props)
    return str2;
  return isScalar(node) || str2[0] === "{" || str2[0] === "[" ? `${props} ${str2}` : `${props}
${ctx.indent}${str2}`;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyPair.js
function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
  const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
  let keyComment = isNode(key) && key.comment || null;
  if (simpleKeys) {
    if (keyComment) {
      throw new Error("With simple keys, key nodes cannot have comments");
    }
    if (isCollection(key) || !isNode(key) && typeof key === "object") {
      const msg = "With simple keys, collection cannot be used as a key value";
      throw new Error(msg);
    }
  }
  let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || isCollection(key) || (isScalar(key) ? key.type === Scalar.BLOCK_FOLDED || key.type === Scalar.BLOCK_LITERAL : typeof key === "object"));
  ctx = Object.assign({}, ctx, {
    allNullValues: false,
    implicitKey: !explicitKey && (simpleKeys || !allNullValues),
    indent: indent + indentStep
  });
  let keyCommentDone = false;
  let chompKeep = false;
  let str2 = stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
  if (!explicitKey && !ctx.inFlow && str2.length > 1024) {
    if (simpleKeys)
      throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
    explicitKey = true;
  }
  if (ctx.inFlow) {
    if (allNullValues || value == null) {
      if (keyCommentDone && onComment)
        onComment();
      return str2 === "" ? "?" : explicitKey ? `? ${str2}` : str2;
    }
  } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
    str2 = `? ${str2}`;
    if (keyComment && !keyCommentDone) {
      str2 += lineComment(str2, ctx.indent, commentString(keyComment));
    } else if (chompKeep && onChompKeep)
      onChompKeep();
    return str2;
  }
  if (keyCommentDone)
    keyComment = null;
  if (explicitKey) {
    if (keyComment)
      str2 += lineComment(str2, ctx.indent, commentString(keyComment));
    str2 = `? ${str2}
${indent}:`;
  } else {
    str2 = `${str2}:`;
    if (keyComment)
      str2 += lineComment(str2, ctx.indent, commentString(keyComment));
  }
  let vsb, vcb, valueComment;
  if (isNode(value)) {
    vsb = !!value.spaceBefore;
    vcb = value.commentBefore;
    valueComment = value.comment;
  } else {
    vsb = false;
    vcb = null;
    valueComment = null;
    if (value && typeof value === "object")
      value = doc.createNode(value);
  }
  ctx.implicitKey = false;
  if (!explicitKey && !keyComment && isScalar(value))
    ctx.indentAtStart = str2.length + 1;
  chompKeep = false;
  if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && isSeq(value) && !value.flow && !value.tag && !value.anchor) {
    ctx.indent = ctx.indent.substring(2);
  }
  let valueCommentDone = false;
  const valueStr = stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
  let ws = " ";
  if (keyComment || vsb || vcb) {
    ws = vsb ? "\n" : "";
    if (vcb) {
      const cs = commentString(vcb);
      ws += `
${indentComment(cs, ctx.indent)}`;
    }
    if (valueStr === "" && !ctx.inFlow) {
      if (ws === "\n" && valueComment)
        ws = "\n\n";
    } else {
      ws += `
${ctx.indent}`;
    }
  } else if (!explicitKey && isCollection(value)) {
    const vs0 = valueStr[0];
    const nl0 = valueStr.indexOf("\n");
    const hasNewline = nl0 !== -1;
    const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
    if (hasNewline || !flow) {
      let hasPropsLine = false;
      if (hasNewline && (vs0 === "&" || vs0 === "!")) {
        let sp0 = valueStr.indexOf(" ");
        if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
          sp0 = valueStr.indexOf(" ", sp0 + 1);
        }
        if (sp0 === -1 || nl0 < sp0)
          hasPropsLine = true;
      }
      if (!hasPropsLine)
        ws = `
${ctx.indent}`;
    }
  } else if (valueStr === "" || valueStr[0] === "\n") {
    ws = "";
  }
  str2 += ws + valueStr;
  if (ctx.inFlow) {
    if (valueCommentDone && onComment)
      onComment();
  } else if (valueComment && !valueCommentDone) {
    str2 += lineComment(str2, ctx.indent, commentString(valueComment));
  } else if (chompKeep && onChompKeep) {
    onChompKeep();
  }
  return str2;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/log.js
function warn(logLevel, warning) {
  if (logLevel === "debug" || logLevel === "warn") {
    console.warn(warning);
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/merge.js
var MERGE_KEY = "<<";
var merge = {
  identify: (value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY,
  default: "key",
  tag: "tag:yaml.org,2002:merge",
  test: /^<<$/,
  resolve: () => Object.assign(new Scalar(Symbol(MERGE_KEY)), {
    addToJSMap: addMergeToJSMap
  }),
  stringify: () => MERGE_KEY
};
var isMergeKey = (ctx, key) => (merge.identify(key) || isScalar(key) && (!key.type || key.type === Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default);
function addMergeToJSMap(ctx, map2, value) {
  const source = resolveAliasValue(ctx, value);
  if (isSeq(source))
    for (const it of source.items)
      mergeValue(ctx, map2, it);
  else if (Array.isArray(source))
    for (const it of source)
      mergeValue(ctx, map2, it);
  else
    mergeValue(ctx, map2, source);
}
function mergeValue(ctx, map2, value) {
  const source = resolveAliasValue(ctx, value);
  if (!isMap(source))
    throw new Error("Merge sources must be maps or map aliases");
  const srcMap = source.toJSON(null, ctx, Map);
  for (const [key, value2] of srcMap) {
    if (map2 instanceof Map) {
      if (!map2.has(key))
        map2.set(key, value2);
    } else if (map2 instanceof Set) {
      map2.add(key);
    } else if (!Object.prototype.hasOwnProperty.call(map2, key)) {
      Object.defineProperty(map2, key, {
        value: value2,
        writable: true,
        enumerable: true,
        configurable: true
      });
    }
  }
  return map2;
}
function resolveAliasValue(ctx, value) {
  return ctx && isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/addPairToJSMap.js
function addPairToJSMap(ctx, map2, { key, value }) {
  if (isNode(key) && key.addToJSMap)
    key.addToJSMap(ctx, map2, value);
  else if (isMergeKey(ctx, key))
    addMergeToJSMap(ctx, map2, value);
  else {
    const jsKey = toJS(key, "", ctx);
    if (map2 instanceof Map) {
      map2.set(jsKey, toJS(value, jsKey, ctx));
    } else if (map2 instanceof Set) {
      map2.add(jsKey);
    } else {
      const stringKey = stringifyKey(key, jsKey, ctx);
      const jsValue = toJS(value, stringKey, ctx);
      if (stringKey in map2)
        Object.defineProperty(map2, stringKey, {
          value: jsValue,
          writable: true,
          enumerable: true,
          configurable: true
        });
      else
        map2[stringKey] = jsValue;
    }
  }
  return map2;
}
function stringifyKey(key, jsKey, ctx) {
  if (jsKey === null)
    return "";
  if (typeof jsKey !== "object")
    return String(jsKey);
  if (isNode(key) && ctx?.doc) {
    const strCtx = createStringifyContext(ctx.doc, {});
    strCtx.anchors = /* @__PURE__ */ new Set();
    for (const node of ctx.anchors.keys())
      strCtx.anchors.add(node.anchor);
    strCtx.inFlow = true;
    strCtx.inStringifyKey = true;
    const strKey = key.toString(strCtx);
    if (!ctx.mapKeyWarned) {
      let jsonStr = JSON.stringify(strKey);
      if (jsonStr.length > 40)
        jsonStr = jsonStr.substring(0, 36) + '..."';
      warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
      ctx.mapKeyWarned = true;
    }
    return strKey;
  }
  return JSON.stringify(jsKey);
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Pair.js
function createPair(key, value, ctx) {
  const k = createNode(key, void 0, ctx);
  const v = createNode(value, void 0, ctx);
  return new Pair(k, v);
}
var Pair = class _Pair {
  constructor(key, value = null) {
    Object.defineProperty(this, NODE_TYPE, { value: PAIR });
    this.key = key;
    this.value = value;
  }
  clone(schema4) {
    let { key, value } = this;
    if (isNode(key))
      key = key.clone(schema4);
    if (isNode(value))
      value = value.clone(schema4);
    return new _Pair(key, value);
  }
  toJSON(_, ctx) {
    const pair = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
    return addPairToJSMap(ctx, pair, this);
  }
  toString(ctx, onComment, onChompKeep) {
    return ctx?.doc ? stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyCollection.js
function stringifyCollection(collection, ctx, options) {
  const flow = ctx.inFlow ?? collection.flow;
  const stringify4 = flow ? stringifyFlowCollection : stringifyBlockCollection;
  return stringify4(collection, ctx, options);
}
function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
  const { indent, options: { commentString } } = ctx;
  const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
  let chompKeep = false;
  const lines6 = [];
  for (let i = 0; i < items.length; ++i) {
    const item = items[i];
    let comment2 = null;
    if (isNode(item)) {
      if (!chompKeep && item.spaceBefore)
        lines6.push("");
      addCommentBefore(ctx, lines6, item.commentBefore, chompKeep);
      if (item.comment)
        comment2 = item.comment;
    } else if (isPair(item)) {
      const ik = isNode(item.key) ? item.key : null;
      if (ik) {
        if (!chompKeep && ik.spaceBefore)
          lines6.push("");
        addCommentBefore(ctx, lines6, ik.commentBefore, chompKeep);
      }
    }
    chompKeep = false;
    let str3 = stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
    if (comment2)
      str3 += lineComment(str3, itemIndent, commentString(comment2));
    if (chompKeep && comment2)
      chompKeep = false;
    lines6.push(blockItemPrefix + str3);
  }
  let str2;
  if (lines6.length === 0) {
    str2 = flowChars.start + flowChars.end;
  } else {
    str2 = lines6[0];
    for (let i = 1; i < lines6.length; ++i) {
      const line = lines6[i];
      str2 += line ? `
${indent}${line}` : "\n";
    }
  }
  if (comment) {
    str2 += "\n" + indentComment(commentString(comment), indent);
    if (onComment)
      onComment();
  } else if (chompKeep && onChompKeep)
    onChompKeep();
  return str2;
}
function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
  const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
  itemIndent += indentStep;
  const itemCtx = Object.assign({}, ctx, {
    indent: itemIndent,
    inFlow: true,
    type: null
  });
  let reqNewline = false;
  let linesAtValue = 0;
  const lines6 = [];
  for (let i = 0; i < items.length; ++i) {
    const item = items[i];
    let comment = null;
    if (isNode(item)) {
      if (item.spaceBefore)
        lines6.push("");
      addCommentBefore(ctx, lines6, item.commentBefore, false);
      if (item.comment)
        comment = item.comment;
    } else if (isPair(item)) {
      const ik = isNode(item.key) ? item.key : null;
      if (ik) {
        if (ik.spaceBefore)
          lines6.push("");
        addCommentBefore(ctx, lines6, ik.commentBefore, false);
        if (ik.comment)
          reqNewline = true;
      }
      const iv = isNode(item.value) ? item.value : null;
      if (iv) {
        if (iv.comment)
          comment = iv.comment;
        if (iv.commentBefore)
          reqNewline = true;
      } else if (item.value == null && ik?.comment) {
        comment = ik.comment;
      }
    }
    if (comment)
      reqNewline = true;
    let str2 = stringify(item, itemCtx, () => comment = null);
    reqNewline || (reqNewline = lines6.length > linesAtValue || str2.includes("\n"));
    if (i < items.length - 1) {
      str2 += ",";
    } else if (ctx.options.trailingComma) {
      if (ctx.options.lineWidth > 0) {
        reqNewline || (reqNewline = lines6.reduce((sum, line) => sum + line.length + 2, 2) + (str2.length + 2) > ctx.options.lineWidth);
      }
      if (reqNewline) {
        str2 += ",";
      }
    }
    if (comment)
      str2 += lineComment(str2, itemIndent, commentString(comment));
    lines6.push(str2);
    linesAtValue = lines6.length;
  }
  const { start, end } = flowChars;
  if (lines6.length === 0) {
    return start + end;
  } else {
    if (!reqNewline) {
      const len = lines6.reduce((sum, line) => sum + line.length + 2, 2);
      reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
    }
    if (reqNewline) {
      let str2 = start;
      for (const line of lines6)
        str2 += line ? `
${indentStep}${indent}${line}` : "\n";
      return `${str2}
${indent}${end}`;
    } else {
      return `${start}${fcPadding}${lines6.join(" ")}${fcPadding}${end}`;
    }
  }
}
function addCommentBefore({ indent, options: { commentString } }, lines6, comment, chompKeep) {
  if (comment && chompKeep)
    comment = comment.replace(/^\n+/, "");
  if (comment) {
    const ic = indentComment(commentString(comment), indent);
    lines6.push(ic.trimStart());
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/YAMLMap.js
function findPair(items, key) {
  const k = isScalar(key) ? key.value : key;
  for (const it of items) {
    if (isPair(it)) {
      if (it.key === key || it.key === k)
        return it;
      if (isScalar(it.key) && it.key.value === k)
        return it;
    }
  }
  return void 0;
}
var YAMLMap = class extends Collection {
  static get tagName() {
    return "tag:yaml.org,2002:map";
  }
  constructor(schema4) {
    super(MAP, schema4);
    this.items = [];
  }
  /**
   * A generic collection parsing method that can be extended
   * to other node classes that inherit from YAMLMap
   */
  static from(schema4, obj, ctx) {
    const { keepUndefined, replacer } = ctx;
    const map2 = new this(schema4);
    const add = (key, value) => {
      if (typeof replacer === "function")
        value = replacer.call(obj, key, value);
      else if (Array.isArray(replacer) && !replacer.includes(key))
        return;
      if (value !== void 0 || keepUndefined)
        map2.items.push(createPair(key, value, ctx));
    };
    if (obj instanceof Map) {
      for (const [key, value] of obj)
        add(key, value);
    } else if (obj && typeof obj === "object") {
      for (const key of Object.keys(obj))
        add(key, obj[key]);
    }
    if (typeof schema4.sortMapEntries === "function") {
      map2.items.sort(schema4.sortMapEntries);
    }
    return map2;
  }
  /**
   * Adds a value to the collection.
   *
   * @param overwrite - If not set `true`, using a key that is already in the
   *   collection will throw. Otherwise, overwrites the previous value.
   */
  add(pair, overwrite) {
    let _pair;
    if (isPair(pair))
      _pair = pair;
    else if (!pair || typeof pair !== "object" || !("key" in pair)) {
      _pair = new Pair(pair, pair?.value);
    } else
      _pair = new Pair(pair.key, pair.value);
    const prev = findPair(this.items, _pair.key);
    const sortEntries = this.schema?.sortMapEntries;
    if (prev) {
      if (!overwrite)
        throw new Error(`Key ${_pair.key} already set`);
      if (isScalar(prev.value) && isScalarValue(_pair.value))
        prev.value.value = _pair.value;
      else
        prev.value = _pair.value;
    } else if (sortEntries) {
      const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
      if (i === -1)
        this.items.push(_pair);
      else
        this.items.splice(i, 0, _pair);
    } else {
      this.items.push(_pair);
    }
  }
  delete(key) {
    const it = findPair(this.items, key);
    if (!it)
      return false;
    const del = this.items.splice(this.items.indexOf(it), 1);
    return del.length > 0;
  }
  get(key, keepScalar) {
    const it = findPair(this.items, key);
    const node = it?.value;
    return (!keepScalar && isScalar(node) ? node.value : node) ?? void 0;
  }
  has(key) {
    return !!findPair(this.items, key);
  }
  set(key, value) {
    this.add(new Pair(key, value), true);
  }
  /**
   * @param ctx - Conversion context, originally set in Document#toJS()
   * @param {Class} Type - If set, forces the returned collection type
   * @returns Instance of Type, Map, or Object
   */
  toJSON(_, ctx, Type) {
    const map2 = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
    if (ctx?.onCreate)
      ctx.onCreate(map2);
    for (const item of this.items)
      addPairToJSMap(ctx, map2, item);
    return map2;
  }
  toString(ctx, onComment, onChompKeep) {
    if (!ctx)
      return JSON.stringify(this);
    for (const item of this.items) {
      if (!isPair(item))
        throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
    }
    if (!ctx.allNullValues && this.hasAllNullValues(false))
      ctx = Object.assign({}, ctx, { allNullValues: true });
    return stringifyCollection(this, ctx, {
      blockItemPrefix: "",
      flowChars: { start: "{", end: "}" },
      itemIndent: ctx.indent || "",
      onChompKeep,
      onComment
    });
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/common/map.js
var map = {
  collection: "map",
  default: true,
  nodeClass: YAMLMap,
  tag: "tag:yaml.org,2002:map",
  resolve(map2, onError) {
    if (!isMap(map2))
      onError("Expected a mapping for this tag");
    return map2;
  },
  createNode: (schema4, obj, ctx) => YAMLMap.from(schema4, obj, ctx)
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/YAMLSeq.js
var YAMLSeq = class extends Collection {
  static get tagName() {
    return "tag:yaml.org,2002:seq";
  }
  constructor(schema4) {
    super(SEQ, schema4);
    this.items = [];
  }
  add(value) {
    this.items.push(value);
  }
  /**
   * Removes a value from the collection.
   *
   * `key` must contain a representation of an integer for this to succeed.
   * It may be wrapped in a `Scalar`.
   *
   * @returns `true` if the item was found and removed.
   */
  delete(key) {
    const idx = asItemIndex(key);
    if (typeof idx !== "number")
      return false;
    const del = this.items.splice(idx, 1);
    return del.length > 0;
  }
  get(key, keepScalar) {
    const idx = asItemIndex(key);
    if (typeof idx !== "number")
      return void 0;
    const it = this.items[idx];
    return !keepScalar && isScalar(it) ? it.value : it;
  }
  /**
   * Checks if the collection includes a value with the key `key`.
   *
   * `key` must contain a representation of an integer for this to succeed.
   * It may be wrapped in a `Scalar`.
   */
  has(key) {
    const idx = asItemIndex(key);
    return typeof idx === "number" && idx < this.items.length;
  }
  /**
   * Sets a value in this collection. For `!!set`, `value` needs to be a
   * boolean to add/remove the item from the set.
   *
   * If `key` does not contain a representation of an integer, this will throw.
   * It may be wrapped in a `Scalar`.
   */
  set(key, value) {
    const idx = asItemIndex(key);
    if (typeof idx !== "number")
      throw new Error(`Expected a valid index, not ${key}.`);
    const prev = this.items[idx];
    if (isScalar(prev) && isScalarValue(value))
      prev.value = value;
    else
      this.items[idx] = value;
  }
  toJSON(_, ctx) {
    const seq2 = [];
    if (ctx?.onCreate)
      ctx.onCreate(seq2);
    let i = 0;
    for (const item of this.items)
      seq2.push(toJS(item, String(i++), ctx));
    return seq2;
  }
  toString(ctx, onComment, onChompKeep) {
    if (!ctx)
      return JSON.stringify(this);
    return stringifyCollection(this, ctx, {
      blockItemPrefix: "- ",
      flowChars: { start: "[", end: "]" },
      itemIndent: (ctx.indent || "") + "  ",
      onChompKeep,
      onComment
    });
  }
  static from(schema4, obj, ctx) {
    const { replacer } = ctx;
    const seq2 = new this(schema4);
    if (obj && Symbol.iterator in Object(obj)) {
      let i = 0;
      for (let it of obj) {
        if (typeof replacer === "function") {
          const key = obj instanceof Set ? it : String(i++);
          it = replacer.call(obj, key, it);
        }
        seq2.items.push(createNode(it, void 0, ctx));
      }
    }
    return seq2;
  }
};
function asItemIndex(key) {
  let idx = isScalar(key) ? key.value : key;
  if (idx && typeof idx === "string")
    idx = Number(idx);
  return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/common/seq.js
var seq = {
  collection: "seq",
  default: true,
  nodeClass: YAMLSeq,
  tag: "tag:yaml.org,2002:seq",
  resolve(seq2, onError) {
    if (!isSeq(seq2))
      onError("Expected a sequence for this tag");
    return seq2;
  },
  createNode: (schema4, obj, ctx) => YAMLSeq.from(schema4, obj, ctx)
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/common/string.js
var string = {
  identify: (value) => typeof value === "string",
  default: true,
  tag: "tag:yaml.org,2002:str",
  resolve: (str2) => str2,
  stringify(item, ctx, onComment, onChompKeep) {
    ctx = Object.assign({ actualString: true }, ctx);
    return stringifyString(item, ctx, onComment, onChompKeep);
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/common/null.js
var nullTag = {
  identify: (value) => value == null,
  createNode: () => new Scalar(null),
  default: true,
  tag: "tag:yaml.org,2002:null",
  test: /^(?:~|[Nn]ull|NULL)?$/,
  resolve: () => new Scalar(null),
  stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/core/bool.js
var boolTag = {
  identify: (value) => typeof value === "boolean",
  default: true,
  tag: "tag:yaml.org,2002:bool",
  test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
  resolve: (str2) => new Scalar(str2[0] === "t" || str2[0] === "T"),
  stringify({ source, value }, ctx) {
    if (source && boolTag.test.test(source)) {
      const sv = source[0] === "t" || source[0] === "T";
      if (value === sv)
        return source;
    }
    return value ? ctx.options.trueStr : ctx.options.falseStr;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyNumber.js
function stringifyNumber({ format, minFractionDigits, tag, value }) {
  if (typeof value === "bigint")
    return String(value);
  const num2 = typeof value === "number" ? value : Number(value);
  if (!isFinite(num2))
    return isNaN(num2) ? ".nan" : num2 < 0 ? "-.inf" : ".inf";
  let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
  if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
    let i = n.indexOf(".");
    if (i < 0) {
      i = n.length;
      n += ".";
    }
    let d = minFractionDigits - (n.length - i - 1);
    while (d-- > 0)
      n += "0";
  }
  return n;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/core/float.js
var floatNaN = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
  resolve: (str2) => str2.slice(-3).toLowerCase() === "nan" ? NaN : str2[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
  stringify: stringifyNumber
};
var floatExp = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  format: "EXP",
  test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
  resolve: (str2) => parseFloat(str2),
  stringify(node) {
    const num2 = Number(node.value);
    return isFinite(num2) ? num2.toExponential() : stringifyNumber(node);
  }
};
var float = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
  resolve(str2) {
    const node = new Scalar(parseFloat(str2));
    const dot = str2.indexOf(".");
    if (dot !== -1 && str2[str2.length - 1] === "0")
      node.minFractionDigits = str2.length - dot - 1;
    return node;
  },
  stringify: stringifyNumber
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/core/int.js
var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
var intResolve = (str2, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str2) : parseInt(str2.substring(offset), radix);
function intStringify(node, radix, prefix) {
  const { value } = node;
  if (intIdentify(value) && value >= 0)
    return prefix + value.toString(radix);
  return stringifyNumber(node);
}
var intOct = {
  identify: (value) => intIdentify(value) && value >= 0,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "OCT",
  test: /^0o[0-7]+$/,
  resolve: (str2, _onError, opt) => intResolve(str2, 2, 8, opt),
  stringify: (node) => intStringify(node, 8, "0o")
};
var int = {
  identify: intIdentify,
  default: true,
  tag: "tag:yaml.org,2002:int",
  test: /^[-+]?[0-9]+$/,
  resolve: (str2, _onError, opt) => intResolve(str2, 0, 10, opt),
  stringify: stringifyNumber
};
var intHex = {
  identify: (value) => intIdentify(value) && value >= 0,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "HEX",
  test: /^0x[0-9a-fA-F]+$/,
  resolve: (str2, _onError, opt) => intResolve(str2, 2, 16, opt),
  stringify: (node) => intStringify(node, 16, "0x")
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/core/schema.js
var schema = [
  map,
  seq,
  string,
  nullTag,
  boolTag,
  intOct,
  int,
  intHex,
  floatNaN,
  floatExp,
  float
];

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/json/schema.js
function intIdentify2(value) {
  return typeof value === "bigint" || Number.isInteger(value);
}
var stringifyJSON = ({ value }) => JSON.stringify(value);
var jsonScalars = [
  {
    identify: (value) => typeof value === "string",
    default: true,
    tag: "tag:yaml.org,2002:str",
    resolve: (str2) => str2,
    stringify: stringifyJSON
  },
  {
    identify: (value) => value == null,
    createNode: () => new Scalar(null),
    default: true,
    tag: "tag:yaml.org,2002:null",
    test: /^null$/,
    resolve: () => null,
    stringify: stringifyJSON
  },
  {
    identify: (value) => typeof value === "boolean",
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^true$|^false$/,
    resolve: (str2) => str2 === "true",
    stringify: stringifyJSON
  },
  {
    identify: intIdentify2,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^-?(?:0|[1-9][0-9]*)$/,
    resolve: (str2, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str2) : parseInt(str2, 10),
    stringify: ({ value }) => intIdentify2(value) ? value.toString() : JSON.stringify(value)
  },
  {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
    resolve: (str2) => parseFloat(str2),
    stringify: stringifyJSON
  }
];
var jsonError = {
  default: true,
  tag: "",
  test: /^/,
  resolve(str2, onError) {
    onError(`Unresolved plain scalar ${JSON.stringify(str2)}`);
    return str2;
  }
};
var schema2 = [map, seq].concat(jsonScalars, jsonError);

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/binary.js
var binary = {
  identify: (value) => value instanceof Uint8Array,
  // Buffer inherits from Uint8Array
  default: false,
  tag: "tag:yaml.org,2002:binary",
  /**
   * Returns a Buffer in node and an Uint8Array in browsers
   *
   * To use the resulting buffer as an image, you'll want to do something like:
   *
   *   const blob = new Blob([buffer], { type: 'image/jpeg' })
   *   document.querySelector('#photo').src = URL.createObjectURL(blob)
   */
  resolve(src, onError) {
    if (typeof atob === "function") {
      const str2 = atob(src.replace(/[\n\r]/g, ""));
      const buffer = new Uint8Array(str2.length);
      for (let i = 0; i < str2.length; ++i)
        buffer[i] = str2.charCodeAt(i);
      return buffer;
    } else {
      onError("This environment does not support reading binary tags; either Buffer or atob is required");
      return src;
    }
  },
  stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
    if (!value)
      return "";
    const buf = value;
    let str2;
    if (typeof btoa === "function") {
      let s = "";
      for (let i = 0; i < buf.length; ++i)
        s += String.fromCharCode(buf[i]);
      str2 = btoa(s);
    } else {
      throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
    }
    type ?? (type = Scalar.BLOCK_LITERAL);
    if (type !== Scalar.QUOTE_DOUBLE) {
      const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
      const n = Math.ceil(str2.length / lineWidth);
      const lines6 = new Array(n);
      for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
        lines6[i] = str2.substr(o, lineWidth);
      }
      str2 = lines6.join(type === Scalar.BLOCK_LITERAL ? "\n" : " ");
    }
    return stringifyString({ comment, type, value: str2 }, ctx, onComment, onChompKeep);
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/pairs.js
function resolvePairs(seq2, onError) {
  if (isSeq(seq2)) {
    for (let i = 0; i < seq2.items.length; ++i) {
      let item = seq2.items[i];
      if (isPair(item))
        continue;
      else if (isMap(item)) {
        if (item.items.length > 1)
          onError("Each pair must have its own sequence indicator");
        const pair = item.items[0] || new Pair(new Scalar(null));
        if (item.commentBefore)
          pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
        if (item.comment) {
          const cn = pair.value ?? pair.key;
          cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
        }
        item = pair;
      }
      seq2.items[i] = isPair(item) ? item : new Pair(item);
    }
  } else
    onError("Expected a sequence for this tag");
  return seq2;
}
function createPairs(schema4, iterable, ctx) {
  const { replacer } = ctx;
  const pairs2 = new YAMLSeq(schema4);
  pairs2.tag = "tag:yaml.org,2002:pairs";
  let i = 0;
  if (iterable && Symbol.iterator in Object(iterable))
    for (let it of iterable) {
      if (typeof replacer === "function")
        it = replacer.call(iterable, String(i++), it);
      let key, value;
      if (Array.isArray(it)) {
        if (it.length === 2) {
          key = it[0];
          value = it[1];
        } else
          throw new TypeError(`Expected [key, value] tuple: ${it}`);
      } else if (it && it instanceof Object) {
        const keys = Object.keys(it);
        if (keys.length === 1) {
          key = keys[0];
          value = it[key];
        } else {
          throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
        }
      } else {
        key = it;
      }
      pairs2.items.push(createPair(key, value, ctx));
    }
  return pairs2;
}
var pairs = {
  collection: "seq",
  default: false,
  tag: "tag:yaml.org,2002:pairs",
  resolve: resolvePairs,
  createNode: createPairs
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/omap.js
var YAMLOMap = class _YAMLOMap extends YAMLSeq {
  constructor() {
    super();
    this.add = YAMLMap.prototype.add.bind(this);
    this.delete = YAMLMap.prototype.delete.bind(this);
    this.get = YAMLMap.prototype.get.bind(this);
    this.has = YAMLMap.prototype.has.bind(this);
    this.set = YAMLMap.prototype.set.bind(this);
    this.tag = _YAMLOMap.tag;
  }
  /**
   * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
   * but TypeScript won't allow widening the signature of a child method.
   */
  toJSON(_, ctx) {
    if (!ctx)
      return super.toJSON(_);
    const map2 = /* @__PURE__ */ new Map();
    if (ctx?.onCreate)
      ctx.onCreate(map2);
    for (const pair of this.items) {
      let key, value;
      if (isPair(pair)) {
        key = toJS(pair.key, "", ctx);
        value = toJS(pair.value, key, ctx);
      } else {
        key = toJS(pair, "", ctx);
      }
      if (map2.has(key))
        throw new Error("Ordered maps must not include duplicate keys");
      map2.set(key, value);
    }
    return map2;
  }
  static from(schema4, iterable, ctx) {
    const pairs2 = createPairs(schema4, iterable, ctx);
    const omap2 = new this();
    omap2.items = pairs2.items;
    return omap2;
  }
};
YAMLOMap.tag = "tag:yaml.org,2002:omap";
var omap = {
  collection: "seq",
  identify: (value) => value instanceof Map,
  nodeClass: YAMLOMap,
  default: false,
  tag: "tag:yaml.org,2002:omap",
  resolve(seq2, onError) {
    const pairs2 = resolvePairs(seq2, onError);
    const seenKeys = [];
    for (const { key } of pairs2.items) {
      if (isScalar(key)) {
        if (seenKeys.includes(key.value)) {
          onError(`Ordered maps must not include duplicate keys: ${key.value}`);
        } else {
          seenKeys.push(key.value);
        }
      }
    }
    return Object.assign(new YAMLOMap(), pairs2);
  },
  createNode: (schema4, iterable, ctx) => YAMLOMap.from(schema4, iterable, ctx)
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/bool.js
function boolStringify({ value, source }, ctx) {
  const boolObj = value ? trueTag : falseTag;
  if (source && boolObj.test.test(source))
    return source;
  return value ? ctx.options.trueStr : ctx.options.falseStr;
}
var trueTag = {
  identify: (value) => value === true,
  default: true,
  tag: "tag:yaml.org,2002:bool",
  test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
  resolve: () => new Scalar(true),
  stringify: boolStringify
};
var falseTag = {
  identify: (value) => value === false,
  default: true,
  tag: "tag:yaml.org,2002:bool",
  test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
  resolve: () => new Scalar(false),
  stringify: boolStringify
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/float.js
var floatNaN2 = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
  resolve: (str2) => str2.slice(-3).toLowerCase() === "nan" ? NaN : str2[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
  stringify: stringifyNumber
};
var floatExp2 = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  format: "EXP",
  test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
  resolve: (str2) => parseFloat(str2.replace(/_/g, "")),
  stringify(node) {
    const num2 = Number(node.value);
    return isFinite(num2) ? num2.toExponential() : stringifyNumber(node);
  }
};
var float2 = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
  resolve(str2) {
    const node = new Scalar(parseFloat(str2.replace(/_/g, "")));
    const dot = str2.indexOf(".");
    if (dot !== -1) {
      const f = str2.substring(dot + 1).replace(/_/g, "");
      if (f[f.length - 1] === "0")
        node.minFractionDigits = f.length;
    }
    return node;
  },
  stringify: stringifyNumber
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/int.js
var intIdentify3 = (value) => typeof value === "bigint" || Number.isInteger(value);
function intResolve2(str2, offset, radix, { intAsBigInt }) {
  const sign = str2[0];
  if (sign === "-" || sign === "+")
    offset += 1;
  str2 = str2.substring(offset).replace(/_/g, "");
  if (intAsBigInt) {
    switch (radix) {
      case 2:
        str2 = `0b${str2}`;
        break;
      case 8:
        str2 = `0o${str2}`;
        break;
      case 16:
        str2 = `0x${str2}`;
        break;
    }
    const n2 = BigInt(str2);
    return sign === "-" ? BigInt(-1) * n2 : n2;
  }
  const n = parseInt(str2, radix);
  return sign === "-" ? -1 * n : n;
}
function intStringify2(node, radix, prefix) {
  const { value } = node;
  if (intIdentify3(value)) {
    const str2 = value.toString(radix);
    return value < 0 ? "-" + prefix + str2.substr(1) : prefix + str2;
  }
  return stringifyNumber(node);
}
var intBin = {
  identify: intIdentify3,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "BIN",
  test: /^[-+]?0b[0-1_]+$/,
  resolve: (str2, _onError, opt) => intResolve2(str2, 2, 2, opt),
  stringify: (node) => intStringify2(node, 2, "0b")
};
var intOct2 = {
  identify: intIdentify3,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "OCT",
  test: /^[-+]?0[0-7_]+$/,
  resolve: (str2, _onError, opt) => intResolve2(str2, 1, 8, opt),
  stringify: (node) => intStringify2(node, 8, "0")
};
var int2 = {
  identify: intIdentify3,
  default: true,
  tag: "tag:yaml.org,2002:int",
  test: /^[-+]?[0-9][0-9_]*$/,
  resolve: (str2, _onError, opt) => intResolve2(str2, 0, 10, opt),
  stringify: stringifyNumber
};
var intHex2 = {
  identify: intIdentify3,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "HEX",
  test: /^[-+]?0x[0-9a-fA-F_]+$/,
  resolve: (str2, _onError, opt) => intResolve2(str2, 2, 16, opt),
  stringify: (node) => intStringify2(node, 16, "0x")
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/set.js
var YAMLSet = class _YAMLSet extends YAMLMap {
  constructor(schema4) {
    super(schema4);
    this.tag = _YAMLSet.tag;
  }
  add(key) {
    let pair;
    if (isPair(key))
      pair = key;
    else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
      pair = new Pair(key.key, null);
    else
      pair = new Pair(key, null);
    const prev = findPair(this.items, pair.key);
    if (!prev)
      this.items.push(pair);
  }
  /**
   * If `keepPair` is `true`, returns the Pair matching `key`.
   * Otherwise, returns the value of that Pair's key.
   */
  get(key, keepPair) {
    const pair = findPair(this.items, key);
    return !keepPair && isPair(pair) ? isScalar(pair.key) ? pair.key.value : pair.key : pair;
  }
  set(key, value) {
    if (typeof value !== "boolean")
      throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
    const prev = findPair(this.items, key);
    if (prev && !value) {
      this.items.splice(this.items.indexOf(prev), 1);
    } else if (!prev && value) {
      this.items.push(new Pair(key));
    }
  }
  toJSON(_, ctx) {
    return super.toJSON(_, ctx, Set);
  }
  toString(ctx, onComment, onChompKeep) {
    if (!ctx)
      return JSON.stringify(this);
    if (this.hasAllNullValues(true))
      return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
    else
      throw new Error("Set items must all have null values");
  }
  static from(schema4, iterable, ctx) {
    const { replacer } = ctx;
    const set2 = new this(schema4);
    if (iterable && Symbol.iterator in Object(iterable))
      for (let value of iterable) {
        if (typeof replacer === "function")
          value = replacer.call(iterable, value, value);
        set2.items.push(createPair(value, null, ctx));
      }
    return set2;
  }
};
YAMLSet.tag = "tag:yaml.org,2002:set";
var set = {
  collection: "map",
  identify: (value) => value instanceof Set,
  nodeClass: YAMLSet,
  default: false,
  tag: "tag:yaml.org,2002:set",
  createNode: (schema4, iterable, ctx) => YAMLSet.from(schema4, iterable, ctx),
  resolve(map2, onError) {
    if (isMap(map2)) {
      if (map2.hasAllNullValues(true))
        return Object.assign(new YAMLSet(), map2);
      else
        onError("Set items must all have null values");
    } else
      onError("Expected a mapping for this tag");
    return map2;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/timestamp.js
function parseSexagesimal(str2, asBigInt) {
  const sign = str2[0];
  const parts = sign === "-" || sign === "+" ? str2.substring(1) : str2;
  const num2 = (n) => asBigInt ? BigInt(n) : Number(n);
  const res = parts.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num2(60) + num2(p), num2(0));
  return sign === "-" ? num2(-1) * res : res;
}
function stringifySexagesimal(node) {
  let { value } = node;
  let num2 = (n) => n;
  if (typeof value === "bigint")
    num2 = (n) => BigInt(n);
  else if (isNaN(value) || !isFinite(value))
    return stringifyNumber(node);
  let sign = "";
  if (value < 0) {
    sign = "-";
    value *= num2(-1);
  }
  const _60 = num2(60);
  const parts = [value % _60];
  if (value < 60) {
    parts.unshift(0);
  } else {
    value = (value - parts[0]) / _60;
    parts.unshift(value % _60);
    if (value >= 60) {
      value = (value - parts[0]) / _60;
      parts.unshift(value);
    }
  }
  return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
}
var intTime = {
  identify: (value) => typeof value === "bigint" || Number.isInteger(value),
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "TIME",
  test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
  resolve: (str2, _onError, { intAsBigInt }) => parseSexagesimal(str2, intAsBigInt),
  stringify: stringifySexagesimal
};
var floatTime = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  format: "TIME",
  test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
  resolve: (str2) => parseSexagesimal(str2, false),
  stringify: stringifySexagesimal
};
var timestamp = {
  identify: (value) => value instanceof Date,
  default: true,
  tag: "tag:yaml.org,2002:timestamp",
  // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
  // may be omitted altogether, resulting in a date format. In such a case, the time part is
  // assumed to be 00:00:00Z (start of day, UTC).
  test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
  resolve(str2) {
    const match = str2.match(timestamp.test);
    if (!match)
      throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
    const [, year, month, day, hour, minute, second] = match.map(Number);
    const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
    let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
    const tz = match[8];
    if (tz && tz !== "Z") {
      let d = parseSexagesimal(tz, false);
      if (Math.abs(d) < 30)
        d *= 60;
      date -= 6e4 * d;
    }
    return new Date(date);
  },
  stringify: ({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/schema.js
var schema3 = [
  map,
  seq,
  string,
  nullTag,
  trueTag,
  falseTag,
  intBin,
  intOct2,
  int2,
  intHex2,
  floatNaN2,
  floatExp2,
  float2,
  binary,
  merge,
  omap,
  pairs,
  set,
  intTime,
  floatTime,
  timestamp
];

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/tags.js
var schemas = /* @__PURE__ */ new Map([
  ["core", schema],
  ["failsafe", [map, seq, string]],
  ["json", schema2],
  ["yaml11", schema3],
  ["yaml-1.1", schema3]
]);
var tagsByName = {
  binary,
  bool: boolTag,
  float,
  floatExp,
  floatNaN,
  floatTime,
  int,
  intHex,
  intOct,
  intTime,
  map,
  merge,
  null: nullTag,
  omap,
  pairs,
  seq,
  set,
  timestamp
};
var coreKnownTags = {
  "tag:yaml.org,2002:binary": binary,
  "tag:yaml.org,2002:merge": merge,
  "tag:yaml.org,2002:omap": omap,
  "tag:yaml.org,2002:pairs": pairs,
  "tag:yaml.org,2002:set": set,
  "tag:yaml.org,2002:timestamp": timestamp
};
function getTags(customTags, schemaName, addMergeTag) {
  const schemaTags = schemas.get(schemaName);
  if (schemaTags && !customTags) {
    return addMergeTag && !schemaTags.includes(merge) ? schemaTags.concat(merge) : schemaTags.slice();
  }
  let tags = schemaTags;
  if (!tags) {
    if (Array.isArray(customTags))
      tags = [];
    else {
      const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
      throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
    }
  }
  if (Array.isArray(customTags)) {
    for (const tag of customTags)
      tags = tags.concat(tag);
  } else if (typeof customTags === "function") {
    tags = customTags(tags.slice());
  }
  if (addMergeTag)
    tags = tags.concat(merge);
  return tags.reduce((tags2, tag) => {
    const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
    if (!tagObj) {
      const tagName = JSON.stringify(tag);
      const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
      throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
    }
    if (!tags2.includes(tagObj))
      tags2.push(tagObj);
    return tags2;
  }, []);
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/Schema.js
var sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
var Schema = class _Schema {
  constructor({ compat, customTags, merge: merge2, resolveKnownTags, schema: schema4, sortMapEntries, toStringDefaults }) {
    this.compat = Array.isArray(compat) ? getTags(compat, "compat") : compat ? getTags(null, compat) : null;
    this.name = typeof schema4 === "string" && schema4 || "core";
    this.knownTags = resolveKnownTags ? coreKnownTags : {};
    this.tags = getTags(customTags, this.name, merge2);
    this.toStringOptions = toStringDefaults ?? null;
    Object.defineProperty(this, MAP, { value: map });
    Object.defineProperty(this, SCALAR, { value: string });
    Object.defineProperty(this, SEQ, { value: seq });
    this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
  }
  clone() {
    const copy = Object.create(_Schema.prototype, Object.getOwnPropertyDescriptors(this));
    copy.tags = this.tags.slice();
    return copy;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyDocument.js
function stringifyDocument(doc, options) {
  const lines6 = [];
  let hasDirectives = options.directives === true;
  if (options.directives !== false && doc.directives) {
    const dir = doc.directives.toString(doc);
    if (dir) {
      lines6.push(dir);
      hasDirectives = true;
    } else if (doc.directives.docStart)
      hasDirectives = true;
  }
  if (hasDirectives)
    lines6.push("---");
  const ctx = createStringifyContext(doc, options);
  const { commentString } = ctx.options;
  if (doc.commentBefore) {
    if (lines6.length !== 1)
      lines6.unshift("");
    const cs = commentString(doc.commentBefore);
    lines6.unshift(indentComment(cs, ""));
  }
  let chompKeep = false;
  let contentComment = null;
  if (doc.contents) {
    if (isNode(doc.contents)) {
      if (doc.contents.spaceBefore && hasDirectives)
        lines6.push("");
      if (doc.contents.commentBefore) {
        const cs = commentString(doc.contents.commentBefore);
        lines6.push(indentComment(cs, ""));
      }
      ctx.forceBlockIndent = !!doc.comment;
      contentComment = doc.contents.comment;
    }
    const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
    let body = stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
    if (contentComment)
      body += lineComment(body, "", commentString(contentComment));
    if ((body[0] === "|" || body[0] === ">") && lines6[lines6.length - 1] === "---") {
      lines6[lines6.length - 1] = `--- ${body}`;
    } else
      lines6.push(body);
  } else {
    lines6.push(stringify(doc.contents, ctx));
  }
  if (doc.directives?.docEnd) {
    if (doc.comment) {
      const cs = commentString(doc.comment);
      if (cs.includes("\n")) {
        lines6.push("...");
        lines6.push(indentComment(cs, ""));
      } else {
        lines6.push(`... ${cs}`);
      }
    } else {
      lines6.push("...");
    }
  } else {
    let dc = doc.comment;
    if (dc && chompKeep)
      dc = dc.replace(/^\n+/, "");
    if (dc) {
      if ((!chompKeep || contentComment) && lines6[lines6.length - 1] !== "")
        lines6.push("");
      lines6.push(indentComment(commentString(dc), ""));
    }
  }
  return lines6.join("\n") + "\n";
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/Document.js
var Document = class _Document {
  constructor(value, replacer, options) {
    this.commentBefore = null;
    this.comment = null;
    this.errors = [];
    this.warnings = [];
    Object.defineProperty(this, NODE_TYPE, { value: DOC });
    let _replacer = null;
    if (typeof replacer === "function" || Array.isArray(replacer)) {
      _replacer = replacer;
    } else if (options === void 0 && replacer) {
      options = replacer;
      replacer = void 0;
    }
    const opt = Object.assign({
      intAsBigInt: false,
      keepSourceTokens: false,
      logLevel: "warn",
      prettyErrors: true,
      strict: true,
      stringKeys: false,
      uniqueKeys: true,
      version: "1.2"
    }, options);
    this.options = opt;
    let { version } = opt;
    if (options?._directives) {
      this.directives = options._directives.atDocument();
      if (this.directives.yaml.explicit)
        version = this.directives.yaml.version;
    } else
      this.directives = new Directives({ version });
    this.setSchema(version, options);
    this.contents = value === void 0 ? null : this.createNode(value, _replacer, options);
  }
  /**
   * Create a deep copy of this Document and its contents.
   *
   * Custom Node values that inherit from `Object` still refer to their original instances.
   */
  clone() {
    const copy = Object.create(_Document.prototype, {
      [NODE_TYPE]: { value: DOC }
    });
    copy.commentBefore = this.commentBefore;
    copy.comment = this.comment;
    copy.errors = this.errors.slice();
    copy.warnings = this.warnings.slice();
    copy.options = Object.assign({}, this.options);
    if (this.directives)
      copy.directives = this.directives.clone();
    copy.schema = this.schema.clone();
    copy.contents = isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
    if (this.range)
      copy.range = this.range.slice();
    return copy;
  }
  /** Adds a value to the document. */
  add(value) {
    if (assertCollection(this.contents))
      this.contents.add(value);
  }
  /** Adds a value to the document. */
  addIn(path, value) {
    if (assertCollection(this.contents))
      this.contents.addIn(path, value);
  }
  /**
   * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
   *
   * If `node` already has an anchor, `name` is ignored.
   * Otherwise, the `node.anchor` value will be set to `name`,
   * or if an anchor with that name is already present in the document,
   * `name` will be used as a prefix for a new unique anchor.
   * If `name` is undefined, the generated anchor will use 'a' as a prefix.
   */
  createAlias(node, name) {
    if (!node.anchor) {
      const prev = anchorNames(this);
      node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
      !name || prev.has(name) ? findNewAnchor(name || "a", prev) : name;
    }
    return new Alias(node.anchor);
  }
  createNode(value, replacer, options) {
    let _replacer = void 0;
    if (typeof replacer === "function") {
      value = replacer.call({ "": value }, "", value);
      _replacer = replacer;
    } else if (Array.isArray(replacer)) {
      const keyToStr = (v) => typeof v === "number" || v instanceof String || v instanceof Number;
      const asStr = replacer.filter(keyToStr).map(String);
      if (asStr.length > 0)
        replacer = replacer.concat(asStr);
      _replacer = replacer;
    } else if (options === void 0 && replacer) {
      options = replacer;
      replacer = void 0;
    }
    const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
    const { onAnchor, setAnchors, sourceObjects } = createNodeAnchors(
      this,
      // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
      anchorPrefix || "a"
    );
    const ctx = {
      aliasDuplicateObjects: aliasDuplicateObjects ?? true,
      keepUndefined: keepUndefined ?? false,
      onAnchor,
      onTagObj,
      replacer: _replacer,
      schema: this.schema,
      sourceObjects
    };
    const node = createNode(value, tag, ctx);
    if (flow && isCollection(node))
      node.flow = true;
    setAnchors();
    return node;
  }
  /**
   * Convert a key and a value into a `Pair` using the current schema,
   * recursively wrapping all values as `Scalar` or `Collection` nodes.
   */
  createPair(key, value, options = {}) {
    const k = this.createNode(key, null, options);
    const v = this.createNode(value, null, options);
    return new Pair(k, v);
  }
  /**
   * Removes a value from the document.
   * @returns `true` if the item was found and removed.
   */
  delete(key) {
    return assertCollection(this.contents) ? this.contents.delete(key) : false;
  }
  /**
   * Removes a value from the document.
   * @returns `true` if the item was found and removed.
   */
  deleteIn(path) {
    if (isEmptyPath(path)) {
      if (this.contents == null)
        return false;
      this.contents = null;
      return true;
    }
    return assertCollection(this.contents) ? this.contents.deleteIn(path) : false;
  }
  /**
   * Returns item at `key`, or `undefined` if not found. By default unwraps
   * scalar values from their surrounding node; to disable set `keepScalar` to
   * `true` (collections are always returned intact).
   */
  get(key, keepScalar) {
    return isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
  }
  /**
   * Returns item at `path`, or `undefined` if not found. By default unwraps
   * scalar values from their surrounding node; to disable set `keepScalar` to
   * `true` (collections are always returned intact).
   */
  getIn(path, keepScalar) {
    if (isEmptyPath(path))
      return !keepScalar && isScalar(this.contents) ? this.contents.value : this.contents;
    return isCollection(this.contents) ? this.contents.getIn(path, keepScalar) : void 0;
  }
  /**
   * Checks if the document includes a value with the key `key`.
   */
  has(key) {
    return isCollection(this.contents) ? this.contents.has(key) : false;
  }
  /**
   * Checks if the document includes a value at `path`.
   */
  hasIn(path) {
    if (isEmptyPath(path))
      return this.contents !== void 0;
    return isCollection(this.contents) ? this.contents.hasIn(path) : false;
  }
  /**
   * Sets a value in this document. For `!!set`, `value` needs to be a
   * boolean to add/remove the item from the set.
   */
  set(key, value) {
    if (this.contents == null) {
      this.contents = collectionFromPath(this.schema, [key], value);
    } else if (assertCollection(this.contents)) {
      this.contents.set(key, value);
    }
  }
  /**
   * Sets a value in this document. For `!!set`, `value` needs to be a
   * boolean to add/remove the item from the set.
   */
  setIn(path, value) {
    if (isEmptyPath(path)) {
      this.contents = value;
    } else if (this.contents == null) {
      this.contents = collectionFromPath(this.schema, Array.from(path), value);
    } else if (assertCollection(this.contents)) {
      this.contents.setIn(path, value);
    }
  }
  /**
   * Change the YAML version and schema used by the document.
   * A `null` version disables support for directives, explicit tags, anchors, and aliases.
   * It also requires the `schema` option to be given as a `Schema` instance value.
   *
   * Overrides all previously set schema options.
   */
  setSchema(version, options = {}) {
    if (typeof version === "number")
      version = String(version);
    let opt;
    switch (version) {
      case "1.1":
        if (this.directives)
          this.directives.yaml.version = "1.1";
        else
          this.directives = new Directives({ version: "1.1" });
        opt = { resolveKnownTags: false, schema: "yaml-1.1" };
        break;
      case "1.2":
      case "next":
        if (this.directives)
          this.directives.yaml.version = version;
        else
          this.directives = new Directives({ version });
        opt = { resolveKnownTags: true, schema: "core" };
        break;
      case null:
        if (this.directives)
          delete this.directives;
        opt = null;
        break;
      default: {
        const sv = JSON.stringify(version);
        throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
      }
    }
    if (options.schema instanceof Object)
      this.schema = options.schema;
    else if (opt)
      this.schema = new Schema(Object.assign(opt, options));
    else
      throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
  }
  // json & jsonArg are only used from toJSON()
  toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
    const ctx = {
      anchors: /* @__PURE__ */ new Map(),
      doc: this,
      keep: !json,
      mapAsMap: mapAsMap === true,
      mapKeyWarned: false,
      maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
    };
    const res = toJS(this.contents, jsonArg ?? "", ctx);
    if (typeof onAnchor === "function")
      for (const { count, res: res2 } of ctx.anchors.values())
        onAnchor(res2, count);
    return typeof reviver === "function" ? applyReviver(reviver, { "": res }, "", res) : res;
  }
  /**
   * A JSON representation of the document `contents`.
   *
   * @param jsonArg Used by `JSON.stringify` to indicate the array index or
   *   property name.
   */
  toJSON(jsonArg, onAnchor) {
    return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
  }
  /** A YAML representation of the document. */
  toString(options = {}) {
    if (this.errors.length > 0)
      throw new Error("Document with errors cannot be stringified");
    if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
      const s = JSON.stringify(options.indent);
      throw new Error(`"indent" option must be a positive integer, not ${s}`);
    }
    return stringifyDocument(this, options);
  }
};
function assertCollection(contents) {
  if (isCollection(contents))
    return true;
  throw new Error("Expected a YAML collection as document contents");
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/errors.js
var YAMLError = class extends Error {
  constructor(name, pos2, code, message) {
    super();
    this.name = name;
    this.code = code;
    this.message = message;
    this.pos = pos2;
  }
};
var YAMLParseError = class extends YAMLError {
  constructor(pos2, code, message) {
    super("YAMLParseError", pos2, code, message);
  }
};
var YAMLWarning = class extends YAMLError {
  constructor(pos2, code, message) {
    super("YAMLWarning", pos2, code, message);
  }
};
var prettifyError = (src, lc) => (error) => {
  if (error.pos[0] === -1)
    return;
  error.linePos = error.pos.map((pos2) => lc.linePos(pos2));
  const { line, col } = error.linePos[0];
  error.message += ` at line ${line}, column ${col}`;
  let ci = col - 1;
  let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
  if (ci >= 60 && lineStr.length > 80) {
    const trimStart = Math.min(ci - 39, lineStr.length - 79);
    lineStr = "\u2026" + lineStr.substring(trimStart);
    ci -= trimStart - 1;
  }
  if (lineStr.length > 80)
    lineStr = lineStr.substring(0, 79) + "\u2026";
  if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
    let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
    if (prev.length > 80)
      prev = prev.substring(0, 79) + "\u2026\n";
    lineStr = prev + lineStr;
  }
  if (/[^ ]/.test(lineStr)) {
    let count = 1;
    const end = error.linePos[1];
    if (end?.line === line && end.col > col) {
      count = Math.max(1, Math.min(end.col - col, 80 - ci));
    }
    const pointer = " ".repeat(ci) + "^".repeat(count);
    error.message += `:

${lineStr}
${pointer}
`;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-props.js
function resolveProps(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
  let spaceBefore = false;
  let atNewline = startOnNewline;
  let hasSpace = startOnNewline;
  let comment = "";
  let commentSep = "";
  let hasNewline = false;
  let reqSpace = false;
  let tab = null;
  let anchor = null;
  let tag = null;
  let newlineAfterProp = null;
  let comma = null;
  let found = null;
  let start = null;
  for (const token of tokens) {
    if (reqSpace) {
      if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
        onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
      reqSpace = false;
    }
    if (tab) {
      if (atNewline && token.type !== "comment" && token.type !== "newline") {
        onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
      }
      tab = null;
    }
    switch (token.type) {
      case "space":
        if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("	")) {
          tab = token;
        }
        hasSpace = true;
        break;
      case "comment": {
        if (!hasSpace)
          onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
        const cb = token.source.substring(1) || " ";
        if (!comment)
          comment = cb;
        else
          comment += commentSep + cb;
        commentSep = "";
        atNewline = false;
        break;
      }
      case "newline":
        if (atNewline) {
          if (comment)
            comment += token.source;
          else if (!found || indicator !== "seq-item-ind")
            spaceBefore = true;
        } else
          commentSep += token.source;
        atNewline = true;
        hasNewline = true;
        if (anchor || tag)
          newlineAfterProp = token;
        hasSpace = true;
        break;
      case "anchor":
        if (anchor)
          onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
        if (token.source.endsWith(":"))
          onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
        anchor = token;
        start ?? (start = token.offset);
        atNewline = false;
        hasSpace = false;
        reqSpace = true;
        break;
      case "tag": {
        if (tag)
          onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
        tag = token;
        start ?? (start = token.offset);
        atNewline = false;
        hasSpace = false;
        reqSpace = true;
        break;
      }
      case indicator:
        if (anchor || tag)
          onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
        if (found)
          onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
        found = token;
        atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
        hasSpace = false;
        break;
      case "comma":
        if (flow) {
          if (comma)
            onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
          comma = token;
          atNewline = false;
          hasSpace = false;
          break;
        }
      // else fallthrough
      default:
        onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
        atNewline = false;
        hasSpace = false;
    }
  }
  const last = tokens[tokens.length - 1];
  const end = last ? last.offset + last.source.length : offset;
  if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
    onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
  }
  if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
    onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
  return {
    comma,
    found,
    spaceBefore,
    comment,
    hasNewline,
    anchor,
    tag,
    newlineAfterProp,
    end,
    start: start ?? end
  };
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/util-contains-newline.js
function containsNewline(key) {
  if (!key)
    return null;
  switch (key.type) {
    case "alias":
    case "scalar":
    case "double-quoted-scalar":
    case "single-quoted-scalar":
      if (key.source.includes("\n"))
        return true;
      if (key.end) {
        for (const st of key.end)
          if (st.type === "newline")
            return true;
      }
      return false;
    case "flow-collection":
      for (const it of key.items) {
        for (const st of it.start)
          if (st.type === "newline")
            return true;
        if (it.sep) {
          for (const st of it.sep)
            if (st.type === "newline")
              return true;
        }
        if (containsNewline(it.key) || containsNewline(it.value))
          return true;
      }
      return false;
    default:
      return true;
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/util-flow-indent-check.js
function flowIndentCheck(indent, fc, onError) {
  if (fc?.type === "flow-collection") {
    const end = fc.end[0];
    if (end.indent === indent && (end.source === "]" || end.source === "}") && containsNewline(fc)) {
      const msg = "Flow end indicator should be more indented than parent";
      onError(end, "BAD_INDENT", msg, true);
    }
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/util-map-includes.js
function mapIncludes(ctx, items, search) {
  const { uniqueKeys } = ctx.options;
  if (uniqueKeys === false)
    return false;
  const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || isScalar(a) && isScalar(b) && a.value === b.value;
  return items.some((pair) => isEqual(pair.key, search));
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-block-map.js
var startColMsg = "All mapping items must start at the same column";
function resolveBlockMap({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, bm, onError, tag) {
  const NodeClass = tag?.nodeClass ?? YAMLMap;
  const map2 = new NodeClass(ctx.schema);
  if (ctx.atRoot)
    ctx.atRoot = false;
  let offset = bm.offset;
  let commentEnd = null;
  for (const collItem of bm.items) {
    const { start, key, sep, value } = collItem;
    const keyProps = resolveProps(start, {
      indicator: "explicit-key-ind",
      next: key ?? sep?.[0],
      offset,
      onError,
      parentIndent: bm.indent,
      startOnNewline: true
    });
    const implicitKey = !keyProps.found;
    if (implicitKey) {
      if (key) {
        if (key.type === "block-seq")
          onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
        else if ("indent" in key && key.indent !== bm.indent)
          onError(offset, "BAD_INDENT", startColMsg);
      }
      if (!keyProps.anchor && !keyProps.tag && !sep) {
        commentEnd = keyProps.end;
        if (keyProps.comment) {
          if (map2.comment)
            map2.comment += "\n" + keyProps.comment;
          else
            map2.comment = keyProps.comment;
        }
        continue;
      }
      if (keyProps.newlineAfterProp || containsNewline(key)) {
        onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
      }
    } else if (keyProps.found?.indent !== bm.indent) {
      onError(offset, "BAD_INDENT", startColMsg);
    }
    ctx.atKey = true;
    const keyStart = keyProps.end;
    const keyNode = key ? composeNode2(ctx, key, keyProps, onError) : composeEmptyNode2(ctx, keyStart, start, null, keyProps, onError);
    if (ctx.schema.compat)
      flowIndentCheck(bm.indent, key, onError);
    ctx.atKey = false;
    if (mapIncludes(ctx, map2.items, keyNode))
      onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
    const valueProps = resolveProps(sep ?? [], {
      indicator: "map-value-ind",
      next: value,
      offset: keyNode.range[2],
      onError,
      parentIndent: bm.indent,
      startOnNewline: !key || key.type === "block-scalar"
    });
    offset = valueProps.end;
    if (valueProps.found) {
      if (implicitKey) {
        if (value?.type === "block-map" && !valueProps.hasNewline)
          onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
        if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
          onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
      }
      const valueNode = value ? composeNode2(ctx, value, valueProps, onError) : composeEmptyNode2(ctx, offset, sep, null, valueProps, onError);
      if (ctx.schema.compat)
        flowIndentCheck(bm.indent, value, onError);
      offset = valueNode.range[2];
      const pair = new Pair(keyNode, valueNode);
      if (ctx.options.keepSourceTokens)
        pair.srcToken = collItem;
      map2.items.push(pair);
    } else {
      if (implicitKey)
        onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
      if (valueProps.comment) {
        if (keyNode.comment)
          keyNode.comment += "\n" + valueProps.comment;
        else
          keyNode.comment = valueProps.comment;
      }
      const pair = new Pair(keyNode);
      if (ctx.options.keepSourceTokens)
        pair.srcToken = collItem;
      map2.items.push(pair);
    }
  }
  if (commentEnd && commentEnd < offset)
    onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
  map2.range = [bm.offset, offset, commentEnd ?? offset];
  return map2;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-block-seq.js
function resolveBlockSeq({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, bs, onError, tag) {
  const NodeClass = tag?.nodeClass ?? YAMLSeq;
  const seq2 = new NodeClass(ctx.schema);
  if (ctx.atRoot)
    ctx.atRoot = false;
  if (ctx.atKey)
    ctx.atKey = false;
  let offset = bs.offset;
  let commentEnd = null;
  for (const { start, value } of bs.items) {
    const props = resolveProps(start, {
      indicator: "seq-item-ind",
      next: value,
      offset,
      onError,
      parentIndent: bs.indent,
      startOnNewline: true
    });
    if (!props.found) {
      if (props.anchor || props.tag || value) {
        if (value?.type === "block-seq")
          onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
        else
          onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
      } else {
        commentEnd = props.end;
        if (props.comment)
          seq2.comment = props.comment;
        continue;
      }
    }
    const node = value ? composeNode2(ctx, value, props, onError) : composeEmptyNode2(ctx, props.end, start, null, props, onError);
    if (ctx.schema.compat)
      flowIndentCheck(bs.indent, value, onError);
    offset = node.range[2];
    seq2.items.push(node);
  }
  seq2.range = [bs.offset, offset, commentEnd ?? offset];
  return seq2;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-end.js
function resolveEnd(end, offset, reqSpace, onError) {
  let comment = "";
  if (end) {
    let hasSpace = false;
    let sep = "";
    for (const token of end) {
      const { source, type } = token;
      switch (type) {
        case "space":
          hasSpace = true;
          break;
        case "comment": {
          if (reqSpace && !hasSpace)
            onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
          const cb = source.substring(1) || " ";
          if (!comment)
            comment = cb;
          else
            comment += sep + cb;
          sep = "";
          break;
        }
        case "newline":
          if (comment)
            sep += source;
          hasSpace = true;
          break;
        default:
          onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
      }
      offset += source.length;
    }
  }
  return { comment, offset };
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-flow-collection.js
var blockMsg = "Block collections are not allowed within flow collections";
var isBlock = (token) => token && (token.type === "block-map" || token.type === "block-seq");
function resolveFlowCollection({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, fc, onError, tag) {
  const isMap2 = fc.start.source === "{";
  const fcName = isMap2 ? "flow map" : "flow sequence";
  const NodeClass = tag?.nodeClass ?? (isMap2 ? YAMLMap : YAMLSeq);
  const coll = new NodeClass(ctx.schema);
  coll.flow = true;
  const atRoot = ctx.atRoot;
  if (atRoot)
    ctx.atRoot = false;
  if (ctx.atKey)
    ctx.atKey = false;
  let offset = fc.offset + fc.start.source.length;
  for (let i = 0; i < fc.items.length; ++i) {
    const collItem = fc.items[i];
    const { start, key, sep, value } = collItem;
    const props = resolveProps(start, {
      flow: fcName,
      indicator: "explicit-key-ind",
      next: key ?? sep?.[0],
      offset,
      onError,
      parentIndent: fc.indent,
      startOnNewline: false
    });
    if (!props.found) {
      if (!props.anchor && !props.tag && !sep && !value) {
        if (i === 0 && props.comma)
          onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
        else if (i < fc.items.length - 1)
          onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
        if (props.comment) {
          if (coll.comment)
            coll.comment += "\n" + props.comment;
          else
            coll.comment = props.comment;
        }
        offset = props.end;
        continue;
      }
      if (!isMap2 && ctx.options.strict && containsNewline(key))
        onError(
          key,
          // checked by containsNewline()
          "MULTILINE_IMPLICIT_KEY",
          "Implicit keys of flow sequence pairs need to be on a single line"
        );
    }
    if (i === 0) {
      if (props.comma)
        onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
    } else {
      if (!props.comma)
        onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
      if (props.comment) {
        let prevItemComment = "";
        loop: for (const st of start) {
          switch (st.type) {
            case "comma":
            case "space":
              break;
            case "comment":
              prevItemComment = st.source.substring(1);
              break loop;
            default:
              break loop;
          }
        }
        if (prevItemComment) {
          let prev = coll.items[coll.items.length - 1];
          if (isPair(prev))
            prev = prev.value ?? prev.key;
          if (prev.comment)
            prev.comment += "\n" + prevItemComment;
          else
            prev.comment = prevItemComment;
          props.comment = props.comment.substring(prevItemComment.length + 1);
        }
      }
    }
    if (!isMap2 && !sep && !props.found) {
      const valueNode = value ? composeNode2(ctx, value, props, onError) : composeEmptyNode2(ctx, props.end, sep, null, props, onError);
      coll.items.push(valueNode);
      offset = valueNode.range[2];
      if (isBlock(value))
        onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
    } else {
      ctx.atKey = true;
      const keyStart = props.end;
      const keyNode = key ? composeNode2(ctx, key, props, onError) : composeEmptyNode2(ctx, keyStart, start, null, props, onError);
      if (isBlock(key))
        onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
      ctx.atKey = false;
      const valueProps = resolveProps(sep ?? [], {
        flow: fcName,
        indicator: "map-value-ind",
        next: value,
        offset: keyNode.range[2],
        onError,
        parentIndent: fc.indent,
        startOnNewline: false
      });
      if (valueProps.found) {
        if (!isMap2 && !props.found && ctx.options.strict) {
          if (sep)
            for (const st of sep) {
              if (st === valueProps.found)
                break;
              if (st.type === "newline") {
                onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                break;
              }
            }
          if (props.start < valueProps.found.offset - 1024)
            onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
        }
      } else if (value) {
        if ("source" in value && value.source?.[0] === ":")
          onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
        else
          onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
      }
      const valueNode = value ? composeNode2(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode2(ctx, valueProps.end, sep, null, valueProps, onError) : null;
      if (valueNode) {
        if (isBlock(value))
          onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
      } else if (valueProps.comment) {
        if (keyNode.comment)
          keyNode.comment += "\n" + valueProps.comment;
        else
          keyNode.comment = valueProps.comment;
      }
      const pair = new Pair(keyNode, valueNode);
      if (ctx.options.keepSourceTokens)
        pair.srcToken = collItem;
      if (isMap2) {
        const map2 = coll;
        if (mapIncludes(ctx, map2.items, keyNode))
          onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
        map2.items.push(pair);
      } else {
        const map2 = new YAMLMap(ctx.schema);
        map2.flow = true;
        map2.items.push(pair);
        const endRange = (valueNode ?? keyNode).range;
        map2.range = [keyNode.range[0], endRange[1], endRange[2]];
        coll.items.push(map2);
      }
      offset = valueNode ? valueNode.range[2] : valueProps.end;
    }
  }
  const expectedEnd = isMap2 ? "}" : "]";
  const [ce, ...ee] = fc.end;
  let cePos = offset;
  if (ce?.source === expectedEnd)
    cePos = ce.offset + ce.source.length;
  else {
    const name = fcName[0].toUpperCase() + fcName.substring(1);
    const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
    onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
    if (ce && ce.source.length !== 1)
      ee.unshift(ce);
  }
  if (ee.length > 0) {
    const end = resolveEnd(ee, cePos, ctx.options.strict, onError);
    if (end.comment) {
      if (coll.comment)
        coll.comment += "\n" + end.comment;
      else
        coll.comment = end.comment;
    }
    coll.range = [fc.offset, cePos, end.offset];
  } else {
    coll.range = [fc.offset, cePos, cePos];
  }
  return coll;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/compose-collection.js
function resolveCollection(CN2, ctx, token, onError, tagName, tag) {
  const coll = token.type === "block-map" ? resolveBlockMap(CN2, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq(CN2, ctx, token, onError, tag) : resolveFlowCollection(CN2, ctx, token, onError, tag);
  const Coll = coll.constructor;
  if (tagName === "!" || tagName === Coll.tagName) {
    coll.tag = Coll.tagName;
    return coll;
  }
  if (tagName)
    coll.tag = tagName;
  return coll;
}
function composeCollection(CN2, ctx, token, props, onError) {
  const tagToken = props.tag;
  const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
  if (token.type === "block-seq") {
    const { anchor, newlineAfterProp: nl } = props;
    const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
    if (lastProp && (!nl || nl.offset < lastProp.offset)) {
      const message = "Missing newline after block sequence props";
      onError(lastProp, "MISSING_CHAR", message);
    }
  }
  const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
  if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.tagName && expType === "seq") {
    return resolveCollection(CN2, ctx, token, onError, tagName);
  }
  let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
  if (!tag) {
    const kt = ctx.schema.knownTags[tagName];
    if (kt?.collection === expType) {
      ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
      tag = kt;
    } else {
      if (kt) {
        onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
      } else {
        onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
      }
      return resolveCollection(CN2, ctx, token, onError, tagName);
    }
  }
  const coll = resolveCollection(CN2, ctx, token, onError, tagName, tag);
  const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
  const node = isNode(res) ? res : new Scalar(res);
  node.range = coll.range;
  node.tag = tagName;
  if (tag?.format)
    node.format = tag.format;
  return node;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-block-scalar.js
function resolveBlockScalar(ctx, scalar, onError) {
  const start = scalar.offset;
  const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
  if (!header)
    return { value: "", type: null, comment: "", range: [start, start, start] };
  const type = header.mode === ">" ? Scalar.BLOCK_FOLDED : Scalar.BLOCK_LITERAL;
  const lines6 = scalar.source ? splitLines(scalar.source) : [];
  let chompStart = lines6.length;
  for (let i = lines6.length - 1; i >= 0; --i) {
    const content = lines6[i][1];
    if (content === "" || content === "\r")
      chompStart = i;
    else
      break;
  }
  if (chompStart === 0) {
    const value2 = header.chomp === "+" && lines6.length > 0 ? "\n".repeat(Math.max(1, lines6.length - 1)) : "";
    let end2 = start + header.length;
    if (scalar.source)
      end2 += scalar.source.length;
    return { value: value2, type, comment: header.comment, range: [start, end2, end2] };
  }
  let trimIndent = scalar.indent + header.indent;
  let offset = scalar.offset + header.length;
  let contentStart = 0;
  for (let i = 0; i < chompStart; ++i) {
    const [indent, content] = lines6[i];
    if (content === "" || content === "\r") {
      if (header.indent === 0 && indent.length > trimIndent)
        trimIndent = indent.length;
    } else {
      if (indent.length < trimIndent) {
        const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
        onError(offset + indent.length, "MISSING_CHAR", message);
      }
      if (header.indent === 0)
        trimIndent = indent.length;
      contentStart = i;
      if (trimIndent === 0 && !ctx.atRoot) {
        const message = "Block scalar values in collections must be indented";
        onError(offset, "BAD_INDENT", message);
      }
      break;
    }
    offset += indent.length + content.length + 1;
  }
  for (let i = lines6.length - 1; i >= chompStart; --i) {
    if (lines6[i][0].length > trimIndent)
      chompStart = i + 1;
  }
  let value = "";
  let sep = "";
  let prevMoreIndented = false;
  for (let i = 0; i < contentStart; ++i)
    value += lines6[i][0].slice(trimIndent) + "\n";
  for (let i = contentStart; i < chompStart; ++i) {
    let [indent, content] = lines6[i];
    offset += indent.length + content.length + 1;
    const crlf = content[content.length - 1] === "\r";
    if (crlf)
      content = content.slice(0, -1);
    if (content && indent.length < trimIndent) {
      const src = header.indent ? "explicit indentation indicator" : "first line";
      const message = `Block scalar lines must not be less indented than their ${src}`;
      onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
      indent = "";
    }
    if (type === Scalar.BLOCK_LITERAL) {
      value += sep + indent.slice(trimIndent) + content;
      sep = "\n";
    } else if (indent.length > trimIndent || content[0] === "	") {
      if (sep === " ")
        sep = "\n";
      else if (!prevMoreIndented && sep === "\n")
        sep = "\n\n";
      value += sep + indent.slice(trimIndent) + content;
      sep = "\n";
      prevMoreIndented = true;
    } else if (content === "") {
      if (sep === "\n")
        value += "\n";
      else
        sep = "\n";
    } else {
      value += sep + content;
      sep = " ";
      prevMoreIndented = false;
    }
  }
  switch (header.chomp) {
    case "-":
      break;
    case "+":
      for (let i = chompStart; i < lines6.length; ++i)
        value += "\n" + lines6[i][0].slice(trimIndent);
      if (value[value.length - 1] !== "\n")
        value += "\n";
      break;
    default:
      value += "\n";
  }
  const end = start + header.length + scalar.source.length;
  return { value, type, comment: header.comment, range: [start, end, end] };
}
function parseBlockScalarHeader({ offset, props }, strict, onError) {
  if (props[0].type !== "block-scalar-header") {
    onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
    return null;
  }
  const { source } = props[0];
  const mode = source[0];
  let indent = 0;
  let chomp = "";
  let error = -1;
  for (let i = 1; i < source.length; ++i) {
    const ch = source[i];
    if (!chomp && (ch === "-" || ch === "+"))
      chomp = ch;
    else {
      const n = Number(ch);
      if (!indent && n)
        indent = n;
      else if (error === -1)
        error = offset + i;
    }
  }
  if (error !== -1)
    onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
  let hasSpace = false;
  let comment = "";
  let length = source.length;
  for (let i = 1; i < props.length; ++i) {
    const token = props[i];
    switch (token.type) {
      case "space":
        hasSpace = true;
      // fallthrough
      case "newline":
        length += token.source.length;
        break;
      case "comment":
        if (strict && !hasSpace) {
          const message = "Comments must be separated from other tokens by white space characters";
          onError(token, "MISSING_CHAR", message);
        }
        length += token.source.length;
        comment = token.source.substring(1);
        break;
      case "error":
        onError(token, "UNEXPECTED_TOKEN", token.message);
        length += token.source.length;
        break;
      /* istanbul ignore next should not happen */
      default: {
        const message = `Unexpected token in block scalar header: ${token.type}`;
        onError(token, "UNEXPECTED_TOKEN", message);
        const ts = token.source;
        if (ts && typeof ts === "string")
          length += ts.length;
      }
    }
  }
  return { mode, indent, chomp, comment, length };
}
function splitLines(source) {
  const split = source.split(/\n( *)/);
  const first = split[0];
  const m = first.match(/^( *)/);
  const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
  const lines6 = [line0];
  for (let i = 1; i < split.length; i += 2)
    lines6.push([split[i], split[i + 1]]);
  return lines6;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-flow-scalar.js
function resolveFlowScalar(scalar, strict, onError) {
  const { offset, type, source, end } = scalar;
  let _type;
  let value;
  const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
  switch (type) {
    case "scalar":
      _type = Scalar.PLAIN;
      value = plainValue(source, _onError);
      break;
    case "single-quoted-scalar":
      _type = Scalar.QUOTE_SINGLE;
      value = singleQuotedValue(source, _onError);
      break;
    case "double-quoted-scalar":
      _type = Scalar.QUOTE_DOUBLE;
      value = doubleQuotedValue(source, _onError);
      break;
    /* istanbul ignore next should not happen */
    default:
      onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
      return {
        value: "",
        type: null,
        comment: "",
        range: [offset, offset + source.length, offset + source.length]
      };
  }
  const valueEnd = offset + source.length;
  const re = resolveEnd(end, valueEnd, strict, onError);
  return {
    value,
    type: _type,
    comment: re.comment,
    range: [offset, valueEnd, re.offset]
  };
}
function plainValue(source, onError) {
  let badChar = "";
  switch (source[0]) {
    /* istanbul ignore next should not happen */
    case "	":
      badChar = "a tab character";
      break;
    case ",":
      badChar = "flow indicator character ,";
      break;
    case "%":
      badChar = "directive indicator character %";
      break;
    case "|":
    case ">": {
      badChar = `block scalar indicator ${source[0]}`;
      break;
    }
    case "@":
    case "`": {
      badChar = `reserved character ${source[0]}`;
      break;
    }
  }
  if (badChar)
    onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
  return unfoldLines(source);
}
function singleQuotedValue(source, onError) {
  if (source[source.length - 1] !== "'" || source.length === 1)
    onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
  return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
}
function unfoldLines(source) {
  const line = /(.*?)\r?\n/sy;
  let match = line.exec(source);
  if (!match)
    return source;
  let trimEnd, trimBoth;
  try {
    trimEnd = new RegExp("(?<![ 	])[ 	]+$");
    trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
  } catch {
    trimEnd = /[ \t]+$/;
    trimBoth = /^[ \t]+|[ \t]+$/g;
  }
  let res = match[1].replace(trimEnd, "");
  let sep = " ";
  let pos2 = line.lastIndex;
  while (match = line.exec(source)) {
    const lm = match[1].replace(trimBoth, "");
    if (lm === "") {
      if (sep === "\n")
        res += sep;
      else
        sep = "\n";
    } else {
      res += sep + lm;
      sep = " ";
    }
    pos2 = line.lastIndex;
  }
  const last = /[ \t]*(.*)/sy;
  last.lastIndex = pos2;
  match = last.exec(source);
  return res + sep + (match?.[1] ?? "");
}
function doubleQuotedValue(source, onError) {
  let res = "";
  for (let i = 1; i < source.length - 1; ++i) {
    const ch = source[i];
    if (ch === "\r" && source[i + 1] === "\n")
      continue;
    if (ch === "\n") {
      const { fold, offset } = foldNewline(source, i);
      res += fold;
      i = offset;
    } else if (ch === "\\") {
      let next = source[++i];
      const cc = escapeCodes[next];
      if (cc)
        res += cc;
      else if (next === "\n") {
        next = source[i + 1];
        while (next === " " || next === "	")
          next = source[++i + 1];
      } else if (next === "\r" && source[i + 1] === "\n") {
        next = source[++i + 1];
        while (next === " " || next === "	")
          next = source[++i + 1];
      } else if (next === "x" || next === "u" || next === "U") {
        const length = next === "x" ? 2 : next === "u" ? 4 : 8;
        res += parseCharCode(source, i + 1, length, onError);
        i += length;
      } else {
        const raw = source.substr(i - 1, 2);
        onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
        res += raw;
      }
    } else if (ch === " " || ch === "	") {
      const wsStart = i;
      let next = source[i + 1];
      while (next === " " || next === "	")
        next = source[++i + 1];
      if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
        res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
    } else {
      res += ch;
    }
  }
  if (source[source.length - 1] !== '"' || source.length === 1)
    onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
  return res;
}
function foldNewline(source, offset) {
  let fold = "";
  let ch = source[offset + 1];
  while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
    if (ch === "\r" && source[offset + 2] !== "\n")
      break;
    if (ch === "\n")
      fold += "\n";
    offset += 1;
    ch = source[offset + 1];
  }
  if (!fold)
    fold = " ";
  return { fold, offset };
}
var escapeCodes = {
  "0": "\0",
  // null character
  a: "\x07",
  // bell character
  b: "\b",
  // backspace
  e: "\x1B",
  // escape character
  f: "\f",
  // form feed
  n: "\n",
  // line feed
  r: "\r",
  // carriage return
  t: "	",
  // horizontal tab
  v: "\v",
  // vertical tab
  N: "\x85",
  // Unicode next line
  _: "\xA0",
  // Unicode non-breaking space
  L: "\u2028",
  // Unicode line separator
  P: "\u2029",
  // Unicode paragraph separator
  " ": " ",
  '"': '"',
  "/": "/",
  "\\": "\\",
  "	": "	"
};
function parseCharCode(source, offset, length, onError) {
  const cc = source.substr(offset, length);
  const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
  const code = ok ? parseInt(cc, 16) : NaN;
  try {
    return String.fromCodePoint(code);
  } catch {
    const raw = source.substr(offset - 2, length + 2);
    onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
    return raw;
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/compose-scalar.js
function composeScalar(ctx, token, tagToken, onError) {
  const { value, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar(ctx, token, onError) : resolveFlowScalar(token, ctx.options.strict, onError);
  const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
  let tag;
  if (ctx.options.stringKeys && ctx.atKey) {
    tag = ctx.schema[SCALAR];
  } else if (tagName)
    tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
  else if (token.type === "scalar")
    tag = findScalarTagByTest(ctx, value, token, onError);
  else
    tag = ctx.schema[SCALAR];
  let scalar;
  try {
    const res = tag.resolve(value, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
    scalar = isScalar(res) ? res : new Scalar(res);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
    scalar = new Scalar(value);
  }
  scalar.range = range;
  scalar.source = value;
  if (type)
    scalar.type = type;
  if (tagName)
    scalar.tag = tagName;
  if (tag.format)
    scalar.format = tag.format;
  if (comment)
    scalar.comment = comment;
  return scalar;
}
function findScalarTagByName(schema4, value, tagName, tagToken, onError) {
  if (tagName === "!")
    return schema4[SCALAR];
  const matchWithTest = [];
  for (const tag of schema4.tags) {
    if (!tag.collection && tag.tag === tagName) {
      if (tag.default && tag.test)
        matchWithTest.push(tag);
      else
        return tag;
    }
  }
  for (const tag of matchWithTest)
    if (tag.test?.test(value))
      return tag;
  const kt = schema4.knownTags[tagName];
  if (kt && !kt.collection) {
    schema4.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
    return kt;
  }
  onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
  return schema4[SCALAR];
}
function findScalarTagByTest({ atKey, directives, schema: schema4 }, value, token, onError) {
  const tag = schema4.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value)) || schema4[SCALAR];
  if (schema4.compat) {
    const compat = schema4.compat.find((tag2) => tag2.default && tag2.test?.test(value)) ?? schema4[SCALAR];
    if (tag.tag !== compat.tag) {
      const ts = directives.tagString(tag.tag);
      const cs = directives.tagString(compat.tag);
      const msg = `Value may be parsed as either ${ts} or ${cs}`;
      onError(token, "TAG_RESOLVE_FAILED", msg, true);
    }
  }
  return tag;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/util-empty-scalar-position.js
function emptyScalarPosition(offset, before, pos2) {
  if (before) {
    pos2 ?? (pos2 = before.length);
    for (let i = pos2 - 1; i >= 0; --i) {
      let st = before[i];
      switch (st.type) {
        case "space":
        case "comment":
        case "newline":
          offset -= st.source.length;
          continue;
      }
      st = before[++i];
      while (st?.type === "space") {
        offset += st.source.length;
        st = before[++i];
      }
      break;
    }
  }
  return offset;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/compose-node.js
var CN = { composeNode, composeEmptyNode };
function composeNode(ctx, token, props, onError) {
  const atKey = ctx.atKey;
  const { spaceBefore, comment, anchor, tag } = props;
  let node;
  let isSrcToken = true;
  switch (token.type) {
    case "alias":
      node = composeAlias(ctx, token, onError);
      if (anchor || tag)
        onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
      break;
    case "scalar":
    case "single-quoted-scalar":
    case "double-quoted-scalar":
    case "block-scalar":
      node = composeScalar(ctx, token, tag, onError);
      if (anchor)
        node.anchor = anchor.source.substring(1);
      break;
    case "block-map":
    case "block-seq":
    case "flow-collection":
      try {
        node = composeCollection(CN, ctx, token, props, onError);
        if (anchor)
          node.anchor = anchor.source.substring(1);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        onError(token, "RESOURCE_EXHAUSTION", message);
      }
      break;
    default: {
      const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
      onError(token, "UNEXPECTED_TOKEN", message);
      isSrcToken = false;
    }
  }
  node ?? (node = composeEmptyNode(ctx, token.offset, void 0, null, props, onError));
  if (anchor && node.anchor === "")
    onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
  if (atKey && ctx.options.stringKeys && (!isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
    const msg = "With stringKeys, all keys must be strings";
    onError(tag ?? token, "NON_STRING_KEY", msg);
  }
  if (spaceBefore)
    node.spaceBefore = true;
  if (comment) {
    if (token.type === "scalar" && token.source === "")
      node.comment = comment;
    else
      node.commentBefore = comment;
  }
  if (ctx.options.keepSourceTokens && isSrcToken)
    node.srcToken = token;
  return node;
}
function composeEmptyNode(ctx, offset, before, pos2, { spaceBefore, comment, anchor, tag, end }, onError) {
  const token = {
    type: "scalar",
    offset: emptyScalarPosition(offset, before, pos2),
    indent: -1,
    source: ""
  };
  const node = composeScalar(ctx, token, tag, onError);
  if (anchor) {
    node.anchor = anchor.source.substring(1);
    if (node.anchor === "")
      onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
  }
  if (spaceBefore)
    node.spaceBefore = true;
  if (comment) {
    node.comment = comment;
    node.range[2] = end;
  }
  return node;
}
function composeAlias({ options }, { offset, source, end }, onError) {
  const alias = new Alias(source.substring(1));
  if (alias.source === "")
    onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
  if (alias.source.endsWith(":"))
    onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
  const valueEnd = offset + source.length;
  const re = resolveEnd(end, valueEnd, options.strict, onError);
  alias.range = [offset, valueEnd, re.offset];
  if (re.comment)
    alias.comment = re.comment;
  return alias;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/compose-doc.js
function composeDoc(options, directives, { offset, start, value, end }, onError) {
  const opts = Object.assign({ _directives: directives }, options);
  const doc = new Document(void 0, opts);
  const ctx = {
    atKey: false,
    atRoot: true,
    directives: doc.directives,
    options: doc.options,
    schema: doc.schema
  };
  const props = resolveProps(start, {
    indicator: "doc-start",
    next: value ?? end?.[0],
    offset,
    onError,
    parentIndent: 0,
    startOnNewline: true
  });
  if (props.found) {
    doc.directives.docStart = true;
    if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
      onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
  }
  doc.contents = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
  const contentEnd = doc.contents.range[2];
  const re = resolveEnd(end, contentEnd, false, onError);
  if (re.comment)
    doc.comment = re.comment;
  doc.range = [offset, contentEnd, re.offset];
  return doc;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/composer.js
function getErrorPos(src) {
  if (typeof src === "number")
    return [src, src + 1];
  if (Array.isArray(src))
    return src.length === 2 ? src : [src[0], src[1]];
  const { offset, source } = src;
  return [offset, offset + (typeof source === "string" ? source.length : 1)];
}
function parsePrelude(prelude) {
  let comment = "";
  let atComment = false;
  let afterEmptyLine = false;
  for (let i = 0; i < prelude.length; ++i) {
    const source = prelude[i];
    switch (source[0]) {
      case "#":
        comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
        atComment = true;
        afterEmptyLine = false;
        break;
      case "%":
        if (prelude[i + 1]?.[0] !== "#")
          i += 1;
        atComment = false;
        break;
      default:
        if (!atComment)
          afterEmptyLine = true;
        atComment = false;
    }
  }
  return { comment, afterEmptyLine };
}
var Composer = class {
  constructor(options = {}) {
    this.doc = null;
    this.atDirectives = false;
    this.prelude = [];
    this.errors = [];
    this.warnings = [];
    this.onError = (source, code, message, warning) => {
      const pos2 = getErrorPos(source);
      if (warning)
        this.warnings.push(new YAMLWarning(pos2, code, message));
      else
        this.errors.push(new YAMLParseError(pos2, code, message));
    };
    this.directives = new Directives({ version: options.version || "1.2" });
    this.options = options;
  }
  decorate(doc, afterDoc) {
    const { comment, afterEmptyLine } = parsePrelude(this.prelude);
    if (comment) {
      const dc = doc.contents;
      if (afterDoc) {
        doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
      } else if (afterEmptyLine || doc.directives.docStart || !dc) {
        doc.commentBefore = comment;
      } else if (isCollection(dc) && !dc.flow && dc.items.length > 0) {
        let it = dc.items[0];
        if (isPair(it))
          it = it.key;
        const cb = it.commentBefore;
        it.commentBefore = cb ? `${comment}
${cb}` : comment;
      } else {
        const cb = dc.commentBefore;
        dc.commentBefore = cb ? `${comment}
${cb}` : comment;
      }
    }
    if (afterDoc) {
      for (let i = 0; i < this.errors.length; ++i)
        doc.errors.push(this.errors[i]);
      for (let i = 0; i < this.warnings.length; ++i)
        doc.warnings.push(this.warnings[i]);
    } else {
      doc.errors = this.errors;
      doc.warnings = this.warnings;
    }
    this.prelude = [];
    this.errors = [];
    this.warnings = [];
  }
  /**
   * Current stream status information.
   *
   * Mostly useful at the end of input for an empty stream.
   */
  streamInfo() {
    return {
      comment: parsePrelude(this.prelude).comment,
      directives: this.directives,
      errors: this.errors,
      warnings: this.warnings
    };
  }
  /**
   * Compose tokens into documents.
   *
   * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
   * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
   */
  *compose(tokens, forceDoc = false, endOffset = -1) {
    for (const token of tokens)
      yield* this.next(token);
    yield* this.end(forceDoc, endOffset);
  }
  /** Advance the composer by one CST token. */
  *next(token) {
    switch (token.type) {
      case "directive":
        this.directives.add(token.source, (offset, message, warning) => {
          const pos2 = getErrorPos(token);
          pos2[0] += offset;
          this.onError(pos2, "BAD_DIRECTIVE", message, warning);
        });
        this.prelude.push(token.source);
        this.atDirectives = true;
        break;
      case "document": {
        const doc = composeDoc(this.options, this.directives, token, this.onError);
        if (this.atDirectives && !doc.directives.docStart)
          this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
        this.decorate(doc, false);
        if (this.doc)
          yield this.doc;
        this.doc = doc;
        this.atDirectives = false;
        break;
      }
      case "byte-order-mark":
      case "space":
        break;
      case "comment":
      case "newline":
        this.prelude.push(token.source);
        break;
      case "error": {
        const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
        const error = new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
        if (this.atDirectives || !this.doc)
          this.errors.push(error);
        else
          this.doc.errors.push(error);
        break;
      }
      case "doc-end": {
        if (!this.doc) {
          const msg = "Unexpected doc-end without preceding document";
          this.errors.push(new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
          break;
        }
        this.doc.directives.docEnd = true;
        const end = resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
        this.decorate(this.doc, true);
        if (end.comment) {
          const dc = this.doc.comment;
          this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
        }
        this.doc.range[2] = end.offset;
        break;
      }
      default:
        this.errors.push(new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
    }
  }
  /**
   * Call at end of input to yield any remaining document.
   *
   * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
   * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
   */
  *end(forceDoc = false, endOffset = -1) {
    if (this.doc) {
      this.decorate(this.doc, true);
      yield this.doc;
      this.doc = null;
    } else if (forceDoc) {
      const opts = Object.assign({ _directives: this.directives }, this.options);
      const doc = new Document(void 0, opts);
      if (this.atDirectives)
        this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
      doc.range = [0, endOffset, endOffset];
      this.decorate(doc, false);
      yield doc;
    }
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/cst-visit.js
var BREAK2 = /* @__PURE__ */ Symbol("break visit");
var SKIP2 = /* @__PURE__ */ Symbol("skip children");
var REMOVE2 = /* @__PURE__ */ Symbol("remove item");
function visit2(cst, visitor) {
  if ("type" in cst && cst.type === "document")
    cst = { start: cst.start, value: cst.value };
  _visit(Object.freeze([]), cst, visitor);
}
visit2.BREAK = BREAK2;
visit2.SKIP = SKIP2;
visit2.REMOVE = REMOVE2;
visit2.itemAtPath = (cst, path) => {
  let item = cst;
  for (const [field2, index] of path) {
    const tok = item?.[field2];
    if (tok && "items" in tok) {
      item = tok.items[index];
    } else
      return void 0;
  }
  return item;
};
visit2.parentCollection = (cst, path) => {
  const parent = visit2.itemAtPath(cst, path.slice(0, -1));
  const field2 = path[path.length - 1][0];
  const coll = parent?.[field2];
  if (coll && "items" in coll)
    return coll;
  throw new Error("Parent collection not found");
};
function _visit(path, item, visitor) {
  let ctrl = visitor(item, path);
  if (typeof ctrl === "symbol")
    return ctrl;
  for (const field2 of ["key", "value"]) {
    const token = item[field2];
    if (token && "items" in token) {
      for (let i = 0; i < token.items.length; ++i) {
        const ci = _visit(Object.freeze(path.concat([[field2, i]])), token.items[i], visitor);
        if (typeof ci === "number")
          i = ci - 1;
        else if (ci === BREAK2)
          return BREAK2;
        else if (ci === REMOVE2) {
          token.items.splice(i, 1);
          i -= 1;
        }
      }
      if (typeof ctrl === "function" && field2 === "key")
        ctrl = ctrl(item, path);
    }
  }
  return typeof ctrl === "function" ? ctrl(item, path) : ctrl;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/cst.js
var BOM = "\uFEFF";
var DOCUMENT = "";
var FLOW_END = "";
var SCALAR2 = "";
function tokenType(source) {
  switch (source) {
    case BOM:
      return "byte-order-mark";
    case DOCUMENT:
      return "doc-mode";
    case FLOW_END:
      return "flow-error-end";
    case SCALAR2:
      return "scalar";
    case "---":
      return "doc-start";
    case "...":
      return "doc-end";
    case "":
    case "\n":
    case "\r\n":
      return "newline";
    case "-":
      return "seq-item-ind";
    case "?":
      return "explicit-key-ind";
    case ":":
      return "map-value-ind";
    case "{":
      return "flow-map-start";
    case "}":
      return "flow-map-end";
    case "[":
      return "flow-seq-start";
    case "]":
      return "flow-seq-end";
    case ",":
      return "comma";
  }
  switch (source[0]) {
    case " ":
    case "	":
      return "space";
    case "#":
      return "comment";
    case "%":
      return "directive-line";
    case "*":
      return "alias";
    case "&":
      return "anchor";
    case "!":
      return "tag";
    case "'":
      return "single-quoted-scalar";
    case '"':
      return "double-quoted-scalar";
    case "|":
    case ">":
      return "block-scalar-header";
  }
  return null;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/lexer.js
function isEmpty(ch) {
  switch (ch) {
    case void 0:
    case " ":
    case "\n":
    case "\r":
    case "	":
      return true;
    default:
      return false;
  }
}
var hexDigits = new Set("0123456789ABCDEFabcdef");
var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
var flowIndicatorChars = new Set(",[]{}");
var invalidAnchorChars = new Set(" ,[]{}\n\r	");
var isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);
var Lexer = class {
  constructor() {
    this.atEnd = false;
    this.blockScalarIndent = -1;
    this.blockScalarKeep = false;
    this.buffer = "";
    this.flowKey = false;
    this.flowLevel = 0;
    this.indentNext = 0;
    this.indentValue = 0;
    this.lineEndPos = null;
    this.next = null;
    this.pos = 0;
  }
  /**
   * Generate YAML tokens from the `source` string. If `incomplete`,
   * a part of the last line may be left as a buffer for the next call.
   *
   * @returns A generator of lexical tokens
   */
  *lex(source, incomplete = false) {
    if (source) {
      if (typeof source !== "string")
        throw TypeError("source is not a string");
      this.buffer = this.buffer ? this.buffer + source : source;
      this.lineEndPos = null;
    }
    this.atEnd = !incomplete;
    let next = this.next ?? "stream";
    while (next && (incomplete || this.hasChars(1)))
      next = yield* this.parseNext(next);
  }
  atLineEnd() {
    let i = this.pos;
    let ch = this.buffer[i];
    while (ch === " " || ch === "	")
      ch = this.buffer[++i];
    if (!ch || ch === "#" || ch === "\n")
      return true;
    if (ch === "\r")
      return this.buffer[i + 1] === "\n";
    return false;
  }
  charAt(n) {
    return this.buffer[this.pos + n];
  }
  continueScalar(offset) {
    let ch = this.buffer[offset];
    if (this.indentNext > 0) {
      let indent = 0;
      while (ch === " ")
        ch = this.buffer[++indent + offset];
      if (ch === "\r") {
        const next = this.buffer[indent + offset + 1];
        if (next === "\n" || !next && !this.atEnd)
          return offset + indent + 1;
      }
      return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
    }
    if (ch === "-" || ch === ".") {
      const dt = this.buffer.substr(offset, 3);
      if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
        return -1;
    }
    return offset;
  }
  getLine() {
    let end = this.lineEndPos;
    if (typeof end !== "number" || end !== -1 && end < this.pos) {
      end = this.buffer.indexOf("\n", this.pos);
      this.lineEndPos = end;
    }
    if (end === -1)
      return this.atEnd ? this.buffer.substring(this.pos) : null;
    if (this.buffer[end - 1] === "\r")
      end -= 1;
    return this.buffer.substring(this.pos, end);
  }
  hasChars(n) {
    return this.pos + n <= this.buffer.length;
  }
  setNext(state) {
    this.buffer = this.buffer.substring(this.pos);
    this.pos = 0;
    this.lineEndPos = null;
    this.next = state;
    return null;
  }
  peek(n) {
    return this.buffer.substr(this.pos, n);
  }
  *parseNext(next) {
    switch (next) {
      case "stream":
        return yield* this.parseStream();
      case "line-start":
        return yield* this.parseLineStart();
      case "block-start":
        return yield* this.parseBlockStart();
      case "doc":
        return yield* this.parseDocument();
      case "flow":
        return yield* this.parseFlowCollection();
      case "quoted-scalar":
        return yield* this.parseQuotedScalar();
      case "block-scalar":
        return yield* this.parseBlockScalar();
      case "plain-scalar":
        return yield* this.parsePlainScalar();
    }
  }
  *parseStream() {
    let line = this.getLine();
    if (line === null)
      return this.setNext("stream");
    if (line[0] === BOM) {
      yield* this.pushCount(1);
      line = line.substring(1);
    }
    if (line[0] === "%") {
      let dirEnd = line.length;
      let cs = line.indexOf("#");
      while (cs !== -1) {
        const ch = line[cs - 1];
        if (ch === " " || ch === "	") {
          dirEnd = cs - 1;
          break;
        } else {
          cs = line.indexOf("#", cs + 1);
        }
      }
      while (true) {
        const ch = line[dirEnd - 1];
        if (ch === " " || ch === "	")
          dirEnd -= 1;
        else
          break;
      }
      const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
      yield* this.pushCount(line.length - n);
      this.pushNewline();
      return "stream";
    }
    if (this.atLineEnd()) {
      const sp = yield* this.pushSpaces(true);
      yield* this.pushCount(line.length - sp);
      yield* this.pushNewline();
      return "stream";
    }
    yield DOCUMENT;
    return yield* this.parseLineStart();
  }
  *parseLineStart() {
    const ch = this.charAt(0);
    if (!ch && !this.atEnd)
      return this.setNext("line-start");
    if (ch === "-" || ch === ".") {
      if (!this.atEnd && !this.hasChars(4))
        return this.setNext("line-start");
      const s = this.peek(3);
      if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
        yield* this.pushCount(3);
        this.indentValue = 0;
        this.indentNext = 0;
        return s === "---" ? "doc" : "stream";
      }
    }
    this.indentValue = yield* this.pushSpaces(false);
    if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
      this.indentNext = this.indentValue;
    return yield* this.parseBlockStart();
  }
  *parseBlockStart() {
    const [ch0, ch1] = this.peek(2);
    if (!ch1 && !this.atEnd)
      return this.setNext("block-start");
    if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
      const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
      this.indentNext = this.indentValue + 1;
      this.indentValue += n;
      return "block-start";
    }
    return "doc";
  }
  *parseDocument() {
    yield* this.pushSpaces(true);
    const line = this.getLine();
    if (line === null)
      return this.setNext("doc");
    let n = yield* this.pushIndicators();
    switch (line[n]) {
      case "#":
        yield* this.pushCount(line.length - n);
      // fallthrough
      case void 0:
        yield* this.pushNewline();
        return yield* this.parseLineStart();
      case "{":
      case "[":
        yield* this.pushCount(1);
        this.flowKey = false;
        this.flowLevel = 1;
        return "flow";
      case "}":
      case "]":
        yield* this.pushCount(1);
        return "doc";
      case "*":
        yield* this.pushUntil(isNotAnchorChar);
        return "doc";
      case '"':
      case "'":
        return yield* this.parseQuotedScalar();
      case "|":
      case ">":
        n += yield* this.parseBlockScalarHeader();
        n += yield* this.pushSpaces(true);
        yield* this.pushCount(line.length - n);
        yield* this.pushNewline();
        return yield* this.parseBlockScalar();
      default:
        return yield* this.parsePlainScalar();
    }
  }
  *parseFlowCollection() {
    let nl, sp;
    let indent = -1;
    do {
      nl = yield* this.pushNewline();
      if (nl > 0) {
        sp = yield* this.pushSpaces(false);
        this.indentValue = indent = sp;
      } else {
        sp = 0;
      }
      sp += yield* this.pushSpaces(true);
    } while (nl + sp > 0);
    const line = this.getLine();
    if (line === null)
      return this.setNext("flow");
    if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
      const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
      if (!atFlowEndMarker) {
        this.flowLevel = 0;
        yield FLOW_END;
        return yield* this.parseLineStart();
      }
    }
    let n = 0;
    while (line[n] === ",") {
      n += yield* this.pushCount(1);
      n += yield* this.pushSpaces(true);
      this.flowKey = false;
    }
    n += yield* this.pushIndicators();
    switch (line[n]) {
      case void 0:
        return "flow";
      case "#":
        yield* this.pushCount(line.length - n);
        return "flow";
      case "{":
      case "[":
        yield* this.pushCount(1);
        this.flowKey = false;
        this.flowLevel += 1;
        return "flow";
      case "}":
      case "]":
        yield* this.pushCount(1);
        this.flowKey = true;
        this.flowLevel -= 1;
        return this.flowLevel ? "flow" : "doc";
      case "*":
        yield* this.pushUntil(isNotAnchorChar);
        return "flow";
      case '"':
      case "'":
        this.flowKey = true;
        return yield* this.parseQuotedScalar();
      case ":": {
        const next = this.charAt(1);
        if (this.flowKey || isEmpty(next) || next === ",") {
          this.flowKey = false;
          yield* this.pushCount(1);
          yield* this.pushSpaces(true);
          return "flow";
        }
      }
      // fallthrough
      default:
        this.flowKey = false;
        return yield* this.parsePlainScalar();
    }
  }
  *parseQuotedScalar() {
    const quote = this.charAt(0);
    let end = this.buffer.indexOf(quote, this.pos + 1);
    if (quote === "'") {
      while (end !== -1 && this.buffer[end + 1] === "'")
        end = this.buffer.indexOf("'", end + 2);
    } else {
      while (end !== -1) {
        let n = 0;
        while (this.buffer[end - 1 - n] === "\\")
          n += 1;
        if (n % 2 === 0)
          break;
        end = this.buffer.indexOf('"', end + 1);
      }
    }
    const qb = this.buffer.substring(0, end);
    let nl = qb.indexOf("\n", this.pos);
    if (nl !== -1) {
      while (nl !== -1) {
        const cs = this.continueScalar(nl + 1);
        if (cs === -1)
          break;
        nl = qb.indexOf("\n", cs);
      }
      if (nl !== -1) {
        end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
      }
    }
    if (end === -1) {
      if (!this.atEnd)
        return this.setNext("quoted-scalar");
      end = this.buffer.length;
    }
    yield* this.pushToIndex(end + 1, false);
    return this.flowLevel ? "flow" : "doc";
  }
  *parseBlockScalarHeader() {
    this.blockScalarIndent = -1;
    this.blockScalarKeep = false;
    let i = this.pos;
    while (true) {
      const ch = this.buffer[++i];
      if (ch === "+")
        this.blockScalarKeep = true;
      else if (ch > "0" && ch <= "9")
        this.blockScalarIndent = Number(ch) - 1;
      else if (ch !== "-")
        break;
    }
    return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
  }
  *parseBlockScalar() {
    let nl = this.pos - 1;
    let indent = 0;
    let ch;
    loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
      switch (ch) {
        case " ":
          indent += 1;
          break;
        case "\n":
          nl = i2;
          indent = 0;
          break;
        case "\r": {
          const next = this.buffer[i2 + 1];
          if (!next && !this.atEnd)
            return this.setNext("block-scalar");
          if (next === "\n")
            break;
        }
        // fallthrough
        default:
          break loop;
      }
    }
    if (!ch && !this.atEnd)
      return this.setNext("block-scalar");
    if (indent >= this.indentNext) {
      if (this.blockScalarIndent === -1)
        this.indentNext = indent;
      else {
        this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
      }
      do {
        const cs = this.continueScalar(nl + 1);
        if (cs === -1)
          break;
        nl = this.buffer.indexOf("\n", cs);
      } while (nl !== -1);
      if (nl === -1) {
        if (!this.atEnd)
          return this.setNext("block-scalar");
        nl = this.buffer.length;
      }
    }
    let i = nl + 1;
    ch = this.buffer[i];
    while (ch === " ")
      ch = this.buffer[++i];
    if (ch === "	") {
      while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
        ch = this.buffer[++i];
      nl = i - 1;
    } else if (!this.blockScalarKeep) {
      do {
        let i2 = nl - 1;
        let ch2 = this.buffer[i2];
        if (ch2 === "\r")
          ch2 = this.buffer[--i2];
        const lastChar = i2;
        while (ch2 === " ")
          ch2 = this.buffer[--i2];
        if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
          nl = i2;
        else
          break;
      } while (true);
    }
    yield SCALAR2;
    yield* this.pushToIndex(nl + 1, true);
    return yield* this.parseLineStart();
  }
  *parsePlainScalar() {
    const inFlow = this.flowLevel > 0;
    let end = this.pos - 1;
    let i = this.pos - 1;
    let ch;
    while (ch = this.buffer[++i]) {
      if (ch === ":") {
        const next = this.buffer[i + 1];
        if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
          break;
        end = i;
      } else if (isEmpty(ch)) {
        let next = this.buffer[i + 1];
        if (ch === "\r") {
          if (next === "\n") {
            i += 1;
            ch = "\n";
            next = this.buffer[i + 1];
          } else
            end = i;
        }
        if (next === "#" || inFlow && flowIndicatorChars.has(next))
          break;
        if (ch === "\n") {
          const cs = this.continueScalar(i + 1);
          if (cs === -1)
            break;
          i = Math.max(i, cs - 2);
        }
      } else {
        if (inFlow && flowIndicatorChars.has(ch))
          break;
        end = i;
      }
    }
    if (!ch && !this.atEnd)
      return this.setNext("plain-scalar");
    yield SCALAR2;
    yield* this.pushToIndex(end + 1, true);
    return inFlow ? "flow" : "doc";
  }
  *pushCount(n) {
    if (n > 0) {
      yield this.buffer.substr(this.pos, n);
      this.pos += n;
      return n;
    }
    return 0;
  }
  *pushToIndex(i, allowEmpty) {
    const s = this.buffer.slice(this.pos, i);
    if (s) {
      yield s;
      this.pos += s.length;
      return s.length;
    } else if (allowEmpty)
      yield "";
    return 0;
  }
  *pushIndicators() {
    let n = 0;
    loop: while (true) {
      switch (this.charAt(0)) {
        case "!":
          n += yield* this.pushTag();
          n += yield* this.pushSpaces(true);
          continue loop;
        case "&":
          n += yield* this.pushUntil(isNotAnchorChar);
          n += yield* this.pushSpaces(true);
          continue loop;
        case "-":
        // this is an error
        case "?":
        // this is an error outside flow collections
        case ":": {
          const inFlow = this.flowLevel > 0;
          const ch1 = this.charAt(1);
          if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
            if (!inFlow)
              this.indentNext = this.indentValue + 1;
            else if (this.flowKey)
              this.flowKey = false;
            n += yield* this.pushCount(1);
            n += yield* this.pushSpaces(true);
            continue loop;
          }
        }
      }
      break loop;
    }
    return n;
  }
  *pushTag() {
    if (this.charAt(1) === "<") {
      let i = this.pos + 2;
      let ch = this.buffer[i];
      while (!isEmpty(ch) && ch !== ">")
        ch = this.buffer[++i];
      return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
    } else {
      let i = this.pos + 1;
      let ch = this.buffer[i];
      while (ch) {
        if (tagChars.has(ch))
          ch = this.buffer[++i];
        else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
          ch = this.buffer[i += 3];
        } else
          break;
      }
      return yield* this.pushToIndex(i, false);
    }
  }
  *pushNewline() {
    const ch = this.buffer[this.pos];
    if (ch === "\n")
      return yield* this.pushCount(1);
    else if (ch === "\r" && this.charAt(1) === "\n")
      return yield* this.pushCount(2);
    else
      return 0;
  }
  *pushSpaces(allowTabs) {
    let i = this.pos - 1;
    let ch;
    do {
      ch = this.buffer[++i];
    } while (ch === " " || allowTabs && ch === "	");
    const n = i - this.pos;
    if (n > 0) {
      yield this.buffer.substr(this.pos, n);
      this.pos = i;
    }
    return n;
  }
  *pushUntil(test) {
    let i = this.pos;
    let ch = this.buffer[i];
    while (!test(ch))
      ch = this.buffer[++i];
    return yield* this.pushToIndex(i, false);
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/line-counter.js
var LineCounter = class {
  constructor() {
    this.lineStarts = [];
    this.addNewLine = (offset) => this.lineStarts.push(offset);
    this.linePos = (offset) => {
      let low = 0;
      let high = this.lineStarts.length;
      while (low < high) {
        const mid = low + high >> 1;
        if (this.lineStarts[mid] < offset)
          low = mid + 1;
        else
          high = mid;
      }
      if (this.lineStarts[low] === offset)
        return { line: low + 1, col: 1 };
      if (low === 0)
        return { line: 0, col: offset };
      const start = this.lineStarts[low - 1];
      return { line: low, col: offset - start + 1 };
    };
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/parser.js
function includesToken(list2, type) {
  for (let i = 0; i < list2.length; ++i)
    if (list2[i].type === type)
      return true;
  return false;
}
function findNonEmptyIndex(list2) {
  for (let i = 0; i < list2.length; ++i) {
    switch (list2[i].type) {
      case "space":
      case "comment":
      case "newline":
        break;
      default:
        return i;
    }
  }
  return -1;
}
function isFlowToken(token) {
  switch (token?.type) {
    case "alias":
    case "scalar":
    case "single-quoted-scalar":
    case "double-quoted-scalar":
    case "flow-collection":
      return true;
    default:
      return false;
  }
}
function getPrevProps(parent) {
  switch (parent.type) {
    case "document":
      return parent.start;
    case "block-map": {
      const it = parent.items[parent.items.length - 1];
      return it.sep ?? it.start;
    }
    case "block-seq":
      return parent.items[parent.items.length - 1].start;
    /* istanbul ignore next should not happen */
    default:
      return [];
  }
}
function getFirstKeyStartProps(prev) {
  if (prev.length === 0)
    return [];
  let i = prev.length;
  loop: while (--i >= 0) {
    switch (prev[i].type) {
      case "doc-start":
      case "explicit-key-ind":
      case "map-value-ind":
      case "seq-item-ind":
      case "newline":
        break loop;
    }
  }
  while (prev[++i]?.type === "space") {
  }
  return prev.splice(i, prev.length);
}
function arrayPushArray(target, source) {
  if (source.length < 1e5)
    Array.prototype.push.apply(target, source);
  else
    for (let i = 0; i < source.length; ++i)
      target.push(source[i]);
}
function fixFlowSeqItems(fc) {
  if (fc.start.type === "flow-seq-start") {
    for (const it of fc.items) {
      if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
        if (it.key)
          it.value = it.key;
        delete it.key;
        if (isFlowToken(it.value)) {
          if (it.value.end)
            arrayPushArray(it.value.end, it.sep);
          else
            it.value.end = it.sep;
        } else
          arrayPushArray(it.start, it.sep);
        delete it.sep;
      }
    }
  }
}
var Parser = class {
  /**
   * @param onNewLine - If defined, called separately with the start position of
   *   each new line (in `parse()`, including the start of input).
   */
  constructor(onNewLine) {
    this.atNewLine = true;
    this.atScalar = false;
    this.indent = 0;
    this.offset = 0;
    this.onKeyLine = false;
    this.stack = [];
    this.source = "";
    this.type = "";
    this.lexer = new Lexer();
    this.onNewLine = onNewLine;
  }
  /**
   * Parse `source` as a YAML stream.
   * If `incomplete`, a part of the last line may be left as a buffer for the next call.
   *
   * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
   *
   * @returns A generator of tokens representing each directive, document, and other structure.
   */
  *parse(source, incomplete = false) {
    if (this.onNewLine && this.offset === 0)
      this.onNewLine(0);
    for (const lexeme of this.lexer.lex(source, incomplete))
      yield* this.next(lexeme);
    if (!incomplete)
      yield* this.end();
  }
  /**
   * Advance the parser by the `source` of one lexical token.
   */
  *next(source) {
    this.source = source;
    if (this.atScalar) {
      this.atScalar = false;
      yield* this.step();
      this.offset += source.length;
      return;
    }
    const type = tokenType(source);
    if (!type) {
      const message = `Not a YAML token: ${source}`;
      yield* this.pop({ type: "error", offset: this.offset, message, source });
      this.offset += source.length;
    } else if (type === "scalar") {
      this.atNewLine = false;
      this.atScalar = true;
      this.type = "scalar";
    } else {
      this.type = type;
      yield* this.step();
      switch (type) {
        case "newline":
          this.atNewLine = true;
          this.indent = 0;
          if (this.onNewLine)
            this.onNewLine(this.offset + source.length);
          break;
        case "space":
          if (this.atNewLine && source[0] === " ")
            this.indent += source.length;
          break;
        case "explicit-key-ind":
        case "map-value-ind":
        case "seq-item-ind":
          if (this.atNewLine)
            this.indent += source.length;
          break;
        case "doc-mode":
        case "flow-error-end":
          return;
        default:
          this.atNewLine = false;
      }
      this.offset += source.length;
    }
  }
  /** Call at end of input to push out any remaining constructions */
  *end() {
    while (this.stack.length > 0)
      yield* this.pop();
  }
  get sourceToken() {
    const st = {
      type: this.type,
      offset: this.offset,
      indent: this.indent,
      source: this.source
    };
    return st;
  }
  *step() {
    const top = this.peek(1);
    if (this.type === "doc-end" && top?.type !== "doc-end") {
      while (this.stack.length > 0)
        yield* this.pop();
      this.stack.push({
        type: "doc-end",
        offset: this.offset,
        source: this.source
      });
      return;
    }
    if (!top)
      return yield* this.stream();
    switch (top.type) {
      case "document":
        return yield* this.document(top);
      case "alias":
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
        return yield* this.scalar(top);
      case "block-scalar":
        return yield* this.blockScalar(top);
      case "block-map":
        return yield* this.blockMap(top);
      case "block-seq":
        return yield* this.blockSequence(top);
      case "flow-collection":
        return yield* this.flowCollection(top);
      case "doc-end":
        return yield* this.documentEnd(top);
    }
    yield* this.pop();
  }
  peek(n) {
    return this.stack[this.stack.length - n];
  }
  *pop(error) {
    const token = error ?? this.stack.pop();
    if (!token) {
      const message = "Tried to pop an empty stack";
      yield { type: "error", offset: this.offset, source: "", message };
    } else if (this.stack.length === 0) {
      yield token;
    } else {
      const top = this.peek(1);
      if (token.type === "block-scalar") {
        token.indent = "indent" in top ? top.indent : 0;
      } else if (token.type === "flow-collection" && top.type === "document") {
        token.indent = 0;
      }
      if (token.type === "flow-collection")
        fixFlowSeqItems(token);
      switch (top.type) {
        case "document":
          top.value = token;
          break;
        case "block-scalar":
          top.props.push(token);
          break;
        case "block-map": {
          const it = top.items[top.items.length - 1];
          if (it.value) {
            top.items.push({ start: [], key: token, sep: [] });
            this.onKeyLine = true;
            return;
          } else if (it.sep) {
            it.value = token;
          } else {
            Object.assign(it, { key: token, sep: [] });
            this.onKeyLine = !it.explicitKey;
            return;
          }
          break;
        }
        case "block-seq": {
          const it = top.items[top.items.length - 1];
          if (it.value)
            top.items.push({ start: [], value: token });
          else
            it.value = token;
          break;
        }
        case "flow-collection": {
          const it = top.items[top.items.length - 1];
          if (!it || it.value)
            top.items.push({ start: [], key: token, sep: [] });
          else if (it.sep)
            it.value = token;
          else
            Object.assign(it, { key: token, sep: [] });
          return;
        }
        /* istanbul ignore next should not happen */
        default:
          yield* this.pop();
          yield* this.pop(token);
      }
      if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
        const last = token.items[token.items.length - 1];
        if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
          if (top.type === "document")
            top.end = last.start;
          else
            top.items.push({ start: last.start });
          token.items.splice(-1, 1);
        }
      }
    }
  }
  *stream() {
    switch (this.type) {
      case "directive-line":
        yield { type: "directive", offset: this.offset, source: this.source };
        return;
      case "byte-order-mark":
      case "space":
      case "comment":
      case "newline":
        yield this.sourceToken;
        return;
      case "doc-mode":
      case "doc-start": {
        const doc = {
          type: "document",
          offset: this.offset,
          start: []
        };
        if (this.type === "doc-start")
          doc.start.push(this.sourceToken);
        this.stack.push(doc);
        return;
      }
    }
    yield {
      type: "error",
      offset: this.offset,
      message: `Unexpected ${this.type} token in YAML stream`,
      source: this.source
    };
  }
  *document(doc) {
    if (doc.value)
      return yield* this.lineEnd(doc);
    switch (this.type) {
      case "doc-start": {
        if (findNonEmptyIndex(doc.start) !== -1) {
          yield* this.pop();
          yield* this.step();
        } else
          doc.start.push(this.sourceToken);
        return;
      }
      case "anchor":
      case "tag":
      case "space":
      case "comment":
      case "newline":
        doc.start.push(this.sourceToken);
        return;
    }
    const bv = this.startBlockValue(doc);
    if (bv)
      this.stack.push(bv);
    else {
      yield {
        type: "error",
        offset: this.offset,
        message: `Unexpected ${this.type} token in YAML document`,
        source: this.source
      };
    }
  }
  *scalar(scalar) {
    if (this.type === "map-value-ind") {
      const prev = getPrevProps(this.peek(2));
      const start = getFirstKeyStartProps(prev);
      let sep;
      if (scalar.end) {
        sep = scalar.end;
        sep.push(this.sourceToken);
        delete scalar.end;
      } else
        sep = [this.sourceToken];
      const map2 = {
        type: "block-map",
        offset: scalar.offset,
        indent: scalar.indent,
        items: [{ start, key: scalar, sep }]
      };
      this.onKeyLine = true;
      this.stack[this.stack.length - 1] = map2;
    } else
      yield* this.lineEnd(scalar);
  }
  *blockScalar(scalar) {
    switch (this.type) {
      case "space":
      case "comment":
      case "newline":
        scalar.props.push(this.sourceToken);
        return;
      case "scalar":
        scalar.source = this.source;
        this.atNewLine = true;
        this.indent = 0;
        if (this.onNewLine) {
          let nl = this.source.indexOf("\n") + 1;
          while (nl !== 0) {
            this.onNewLine(this.offset + nl);
            nl = this.source.indexOf("\n", nl) + 1;
          }
        }
        yield* this.pop();
        break;
      /* istanbul ignore next should not happen */
      default:
        yield* this.pop();
        yield* this.step();
    }
  }
  *blockMap(map2) {
    const it = map2.items[map2.items.length - 1];
    switch (this.type) {
      case "newline":
        this.onKeyLine = false;
        if (it.value) {
          const end = "end" in it.value ? it.value.end : void 0;
          const last = Array.isArray(end) ? end[end.length - 1] : void 0;
          if (last?.type === "comment")
            end?.push(this.sourceToken);
          else
            map2.items.push({ start: [this.sourceToken] });
        } else if (it.sep) {
          it.sep.push(this.sourceToken);
        } else {
          it.start.push(this.sourceToken);
        }
        return;
      case "space":
      case "comment":
        if (it.value) {
          map2.items.push({ start: [this.sourceToken] });
        } else if (it.sep) {
          it.sep.push(this.sourceToken);
        } else {
          if (this.atIndentedComment(it.start, map2.indent)) {
            const prev = map2.items[map2.items.length - 2];
            const end = prev?.value?.end;
            if (Array.isArray(end)) {
              arrayPushArray(end, it.start);
              end.push(this.sourceToken);
              map2.items.pop();
              return;
            }
          }
          it.start.push(this.sourceToken);
        }
        return;
    }
    if (this.indent >= map2.indent) {
      const atMapIndent = !this.onKeyLine && this.indent === map2.indent;
      const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
      let start = [];
      if (atNextItem && it.sep && !it.value) {
        const nl = [];
        for (let i = 0; i < it.sep.length; ++i) {
          const st = it.sep[i];
          switch (st.type) {
            case "newline":
              nl.push(i);
              break;
            case "space":
              break;
            case "comment":
              if (st.indent > map2.indent)
                nl.length = 0;
              break;
            default:
              nl.length = 0;
          }
        }
        if (nl.length >= 2)
          start = it.sep.splice(nl[1]);
      }
      switch (this.type) {
        case "anchor":
        case "tag":
          if (atNextItem || it.value) {
            start.push(this.sourceToken);
            map2.items.push({ start });
            this.onKeyLine = true;
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            it.start.push(this.sourceToken);
          }
          return;
        case "explicit-key-ind":
          if (!it.sep && !it.explicitKey) {
            it.start.push(this.sourceToken);
            it.explicitKey = true;
          } else if (atNextItem || it.value) {
            start.push(this.sourceToken);
            map2.items.push({ start, explicitKey: true });
          } else {
            this.stack.push({
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start: [this.sourceToken], explicitKey: true }]
            });
          }
          this.onKeyLine = true;
          return;
        case "map-value-ind":
          if (it.explicitKey) {
            if (!it.sep) {
              if (includesToken(it.start, "newline")) {
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              } else {
                const start2 = getFirstKeyStartProps(it.start);
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                });
              }
            } else if (it.value) {
              map2.items.push({ start: [], key: null, sep: [this.sourceToken] });
            } else if (includesToken(it.sep, "map-value-ind")) {
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start, key: null, sep: [this.sourceToken] }]
              });
            } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
              const start2 = getFirstKeyStartProps(it.start);
              const key = it.key;
              const sep = it.sep;
              sep.push(this.sourceToken);
              delete it.key;
              delete it.sep;
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start: start2, key, sep }]
              });
            } else if (start.length > 0) {
              it.sep = it.sep.concat(start, this.sourceToken);
            } else {
              it.sep.push(this.sourceToken);
            }
          } else {
            if (!it.sep) {
              Object.assign(it, { key: null, sep: [this.sourceToken] });
            } else if (it.value || atNextItem) {
              map2.items.push({ start, key: null, sep: [this.sourceToken] });
            } else if (includesToken(it.sep, "map-value-ind")) {
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start: [], key: null, sep: [this.sourceToken] }]
              });
            } else {
              it.sep.push(this.sourceToken);
            }
          }
          this.onKeyLine = true;
          return;
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar": {
          const fs = this.flowScalar(this.type);
          if (atNextItem || it.value) {
            map2.items.push({ start, key: fs, sep: [] });
            this.onKeyLine = true;
          } else if (it.sep) {
            this.stack.push(fs);
          } else {
            Object.assign(it, { key: fs, sep: [] });
            this.onKeyLine = true;
          }
          return;
        }
        default: {
          const bv = this.startBlockValue(map2);
          if (bv) {
            if (bv.type === "block-seq") {
              if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                yield* this.pop({
                  type: "error",
                  offset: this.offset,
                  message: "Unexpected block-seq-ind on same line with key",
                  source: this.source
                });
                return;
              }
            } else if (atMapIndent) {
              map2.items.push({ start });
            }
            this.stack.push(bv);
            return;
          }
        }
      }
    }
    yield* this.pop();
    yield* this.step();
  }
  *blockSequence(seq2) {
    const it = seq2.items[seq2.items.length - 1];
    switch (this.type) {
      case "newline":
        if (it.value) {
          const end = "end" in it.value ? it.value.end : void 0;
          const last = Array.isArray(end) ? end[end.length - 1] : void 0;
          if (last?.type === "comment")
            end?.push(this.sourceToken);
          else
            seq2.items.push({ start: [this.sourceToken] });
        } else
          it.start.push(this.sourceToken);
        return;
      case "space":
      case "comment":
        if (it.value)
          seq2.items.push({ start: [this.sourceToken] });
        else {
          if (this.atIndentedComment(it.start, seq2.indent)) {
            const prev = seq2.items[seq2.items.length - 2];
            const end = prev?.value?.end;
            if (Array.isArray(end)) {
              arrayPushArray(end, it.start);
              end.push(this.sourceToken);
              seq2.items.pop();
              return;
            }
          }
          it.start.push(this.sourceToken);
        }
        return;
      case "anchor":
      case "tag":
        if (it.value || this.indent <= seq2.indent)
          break;
        it.start.push(this.sourceToken);
        return;
      case "seq-item-ind":
        if (this.indent !== seq2.indent)
          break;
        if (it.value || includesToken(it.start, "seq-item-ind"))
          seq2.items.push({ start: [this.sourceToken] });
        else
          it.start.push(this.sourceToken);
        return;
    }
    if (this.indent > seq2.indent) {
      const bv = this.startBlockValue(seq2);
      if (bv) {
        this.stack.push(bv);
        return;
      }
    }
    yield* this.pop();
    yield* this.step();
  }
  *flowCollection(fc) {
    const it = fc.items[fc.items.length - 1];
    if (this.type === "flow-error-end") {
      let top;
      do {
        yield* this.pop();
        top = this.peek(1);
      } while (top?.type === "flow-collection");
    } else if (fc.end.length === 0) {
      switch (this.type) {
        case "comma":
        case "explicit-key-ind":
          if (!it || it.sep)
            fc.items.push({ start: [this.sourceToken] });
          else
            it.start.push(this.sourceToken);
          return;
        case "map-value-ind":
          if (!it || it.value)
            fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
          else if (it.sep)
            it.sep.push(this.sourceToken);
          else
            Object.assign(it, { key: null, sep: [this.sourceToken] });
          return;
        case "space":
        case "comment":
        case "newline":
        case "anchor":
        case "tag":
          if (!it || it.value)
            fc.items.push({ start: [this.sourceToken] });
          else if (it.sep)
            it.sep.push(this.sourceToken);
          else
            it.start.push(this.sourceToken);
          return;
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar": {
          const fs = this.flowScalar(this.type);
          if (!it || it.value)
            fc.items.push({ start: [], key: fs, sep: [] });
          else if (it.sep)
            this.stack.push(fs);
          else
            Object.assign(it, { key: fs, sep: [] });
          return;
        }
        case "flow-map-end":
        case "flow-seq-end":
          fc.end.push(this.sourceToken);
          return;
      }
      const bv = this.startBlockValue(fc);
      if (bv)
        this.stack.push(bv);
      else {
        yield* this.pop();
        yield* this.step();
      }
    } else {
      const parent = this.peek(2);
      if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
        yield* this.pop();
        yield* this.step();
      } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
        const prev = getPrevProps(parent);
        const start = getFirstKeyStartProps(prev);
        fixFlowSeqItems(fc);
        const sep = fc.end.splice(1, fc.end.length);
        sep.push(this.sourceToken);
        const map2 = {
          type: "block-map",
          offset: fc.offset,
          indent: fc.indent,
          items: [{ start, key: fc, sep }]
        };
        this.onKeyLine = true;
        this.stack[this.stack.length - 1] = map2;
      } else {
        yield* this.lineEnd(fc);
      }
    }
  }
  flowScalar(type) {
    if (this.onNewLine) {
      let nl = this.source.indexOf("\n") + 1;
      while (nl !== 0) {
        this.onNewLine(this.offset + nl);
        nl = this.source.indexOf("\n", nl) + 1;
      }
    }
    return {
      type,
      offset: this.offset,
      indent: this.indent,
      source: this.source
    };
  }
  startBlockValue(parent) {
    switch (this.type) {
      case "alias":
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
        return this.flowScalar(this.type);
      case "block-scalar-header":
        return {
          type: "block-scalar",
          offset: this.offset,
          indent: this.indent,
          props: [this.sourceToken],
          source: ""
        };
      case "flow-map-start":
      case "flow-seq-start":
        return {
          type: "flow-collection",
          offset: this.offset,
          indent: this.indent,
          start: this.sourceToken,
          items: [],
          end: []
        };
      case "seq-item-ind":
        return {
          type: "block-seq",
          offset: this.offset,
          indent: this.indent,
          items: [{ start: [this.sourceToken] }]
        };
      case "explicit-key-ind": {
        this.onKeyLine = true;
        const prev = getPrevProps(parent);
        const start = getFirstKeyStartProps(prev);
        start.push(this.sourceToken);
        return {
          type: "block-map",
          offset: this.offset,
          indent: this.indent,
          items: [{ start, explicitKey: true }]
        };
      }
      case "map-value-ind": {
        this.onKeyLine = true;
        const prev = getPrevProps(parent);
        const start = getFirstKeyStartProps(prev);
        return {
          type: "block-map",
          offset: this.offset,
          indent: this.indent,
          items: [{ start, key: null, sep: [this.sourceToken] }]
        };
      }
    }
    return null;
  }
  atIndentedComment(start, indent) {
    if (this.type !== "comment")
      return false;
    if (this.indent <= indent)
      return false;
    return start.every((st) => st.type === "newline" || st.type === "space");
  }
  *documentEnd(docEnd) {
    if (this.type !== "doc-mode") {
      if (docEnd.end)
        docEnd.end.push(this.sourceToken);
      else
        docEnd.end = [this.sourceToken];
      if (this.type === "newline")
        yield* this.pop();
    }
  }
  *lineEnd(token) {
    switch (this.type) {
      case "comma":
      case "doc-start":
      case "doc-end":
      case "flow-seq-end":
      case "flow-map-end":
      case "map-value-ind":
        yield* this.pop();
        yield* this.step();
        break;
      case "newline":
        this.onKeyLine = false;
      // fallthrough
      case "space":
      case "comment":
      default:
        if (token.end)
          token.end.push(this.sourceToken);
        else
          token.end = [this.sourceToken];
        if (this.type === "newline")
          yield* this.pop();
    }
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/public-api.js
function parseOptions(options) {
  const prettyErrors = options.prettyErrors !== false;
  const lineCounter = options.lineCounter || prettyErrors && new LineCounter() || null;
  return { lineCounter, prettyErrors };
}
function parseDocument(source, options = {}) {
  const { lineCounter, prettyErrors } = parseOptions(options);
  const parser = new Parser(lineCounter?.addNewLine);
  const composer = new Composer(options);
  let doc = null;
  for (const _doc of composer.compose(parser.parse(source), true, source.length)) {
    if (!doc)
      doc = _doc;
    else if (doc.options.logLevel !== "silent") {
      doc.errors.push(new YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
      break;
    }
  }
  if (prettyErrors && lineCounter) {
    doc.errors.forEach(prettifyError(source, lineCounter));
    doc.warnings.forEach(prettifyError(source, lineCounter));
  }
  return doc;
}
function parse(src, reviver, options) {
  let _reviver = void 0;
  if (typeof reviver === "function") {
    _reviver = reviver;
  } else if (options === void 0 && reviver && typeof reviver === "object") {
    options = reviver;
  }
  const doc = parseDocument(src, options);
  if (!doc)
    return null;
  doc.warnings.forEach((warning) => warn(doc.options.logLevel, warning));
  if (doc.errors.length > 0) {
    if (doc.options.logLevel !== "silent")
      throw doc.errors[0];
    else
      doc.errors = [];
  }
  return doc.toJS(Object.assign({ reviver: _reviver }, options));
}
function stringify3(value, replacer, options) {
  let _replacer = null;
  if (typeof replacer === "function" || Array.isArray(replacer)) {
    _replacer = replacer;
  } else if (options === void 0 && replacer) {
    options = replacer;
  }
  if (typeof options === "string")
    options = options.length;
  if (typeof options === "number") {
    const indent = Math.round(options);
    options = indent < 1 ? void 0 : indent > 8 ? { indent: 8 } : { indent };
  }
  if (value === void 0) {
    const { keepUndefined } = options ?? replacer ?? {};
    if (!keepUndefined)
      return void 0;
  }
  if (isDocument(value) && !_replacer)
    return value.toString(options);
  return new Document(value, _replacer, options).toString(options);
}

// cli/src/read-if-present.ts
var isMissing = (error) => error instanceof Error && "code" in error && error.code === "ENOENT";
async function readIfPresent(io2, path) {
  try {
    return new TextDecoder().decode(await io2.readFile(path));
  } catch (error) {
    if (isMissing(error)) return null;
    throw new CliError("usage", `Cannot read ${path}`, EXIT.usage);
  }
}

// cli/src/config.ts
var DEFAULT_API_URL = "https://app.agenticid.cloud";
var CONFIG_FILE = "config.yaml";
var DEFAULT_WORKSPACE = "default";
var HEADER = "# AgenticID CLI sign-ins. Keep this file private: it holds keys.\n# Docs: https://agenticid.cloud/docs/setup/authentication\n";
var configPath = (io2) => `${io2.configDir}/${CONFIG_FILE}`;
var invalid = (io2) => new CliError(
  "invalid_config",
  `${configPath(io2)} is not a valid AgenticID config. Fix or remove it, then run agenticid login`,
  EXIT.usage
);
var optString = (v) => v === void 0 || typeof v === "string" && v.length > 0;
async function readConfig(io2) {
  const text = await readIfPresent(io2, configPath(io2)) ?? "";
  let raw;
  try {
    raw = text.trim() ? parse(text) : {};
  } catch {
    throw invalid(io2);
  }
  if (raw === null) raw = {};
  if (!isRecord(raw) || !optString(raw.default_workspace)) throw invalid(io2);
  const workspaces = raw.workspaces ?? {};
  if (!isRecord(workspaces)) throw invalid(io2);
  for (const workspace of Object.values(workspaces)) {
    if (!isRecord(workspace) || !optString(workspace.api_url) || !optString(workspace.main_key) || !optString(workspace.default_agent)) {
      throw invalid(io2);
    }
    const agents = workspace.agents ?? {};
    if (!isRecord(agents)) throw invalid(io2);
    for (const entry of Object.values(agents)) {
      if (!isRecord(entry) || typeof entry.api_key !== "string" || !entry.api_key || !optString(entry.name)) {
        throw invalid(io2);
      }
    }
  }
  return {
    ...raw.default_workspace ? { default_workspace: raw.default_workspace } : {},
    workspaces
  };
}
async function writeConfig(io2, config) {
  const workspaces = {};
  for (const [name, p] of Object.entries(config.workspaces)) {
    const agents = p.agents && Object.keys(p.agents).length > 0 ? p.agents : void 0;
    workspaces[name] = {
      ...p.api_url ? { api_url: p.api_url } : {},
      ...p.main_key ? { main_key: p.main_key } : {},
      ...p.default_agent ? { default_agent: p.default_agent } : {},
      ...agents ? { agents } : {}
    };
  }
  const body = {
    ...config.default_workspace ? { default_workspace: config.default_workspace } : {},
    workspaces
  };
  await io2.writeFile(configPath(io2), new TextEncoder().encode(HEADER + stringify3(body)));
}
async function folderSelection(io2) {
  if (!io2.folderFile) return;
  try {
    const bytes2 = await io2.folderFile();
    if (!bytes2) return;
    const parsed = parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes2));
    if (!isRecord(parsed)) throw new Error();
    const keys = Object.keys(parsed);
    if (keys.length === 0 || keys.some((k) => k !== "workspace" && k !== "profile" && k !== "agent") || "workspace" in parsed && "profile" in parsed) {
      throw new Error();
    }
    for (const k of keys) {
      const v = parsed[k];
      if (typeof v !== "string" || !v.trim() || v !== v.trim()) throw new Error();
    }
    const { workspace, profile, agent: agent2 } = parsed;
    return {
      ...workspace ?? profile ? { workspace: workspace ?? profile } : {},
      ...agent2 ? { agent: agent2 } : {}
    };
  } catch {
    throw new CliError(
      "invalid_folder",
      'Expected a readable .agenticid file with only workspace and/or agent, like {"workspace":"acme","agent":"ag_123"}',
      EXIT.usage
    );
  }
}
var mask = (key) => key ? `${key.slice(0, 10)}\u2026` : void 0;

// cli/src/render.ts
var pretty = (value) => `${JSON.stringify(value, null, 2)}
`;
function table(rows, header) {
  const all = [header, ...rows];
  const widths = header.map((_, i) => Math.max(...all.map((r) => (r[i] ?? "").length)));
  const line = (r) => r.map((cell2, i) => i === r.length - 1 ? cell2 : cell2.padEnd(widths[i])).join("  ").trimEnd();
  return `${all.map(line).join("\n")}
`;
}
var clip = (text, max) => {
  const one2 = text.replaceAll(/\s+/g, " ").trim();
  return one2.length > max ? `${one2.slice(0, max - 1)}\u2026` : one2;
};
var when = (iso4) => iso4.replace("T", " ").replace(/:\d\d(\.\d+)?Z$/, "Z");
var person = (p) => p ? p.name ? `${p.name} <${p.address}>` : p.address : "";
var people = (list2) => list2.map(person).join(", ");

// cli/src/helpers.ts
var str = (c, name) => c.parsed.flags[name];
var bool = (c, name) => c.parsed.flags[name] === true;
var list = (c, name) => c.parsed.flags[name] ?? [];
var num = (c, name) => c.parsed.flags[name];
var pos = (c, i) => c.parsed.positionals[i];
var need = (c, name) => {
  const value = str(c, name);
  if (value === void 0 || value === "") {
    throw new CliError("usage", `--${name} is required`, EXIT.usage);
  }
  return value;
};
function show(c, data, human) {
  c.io.out(c.json ? pretty(data) : human());
}
var query = (params) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== void 0 && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};
function confirmed(c, what) {
  if (!bool(c, "yes")) {
    throw new CliError(
      "usage",
      `${what} cannot be undone. Run it again with --yes to confirm`,
      EXIT.usage
    );
  }
}
var YES = {
  name: "yes",
  type: "boolean",
  description: "Confirm (needed because this cannot be undone)"
};
function enc(c, i) {
  const value = pos(c, i);
  if (!value) throw new CliError("usage", "Missing argument", EXIT.usage);
  return encodeURIComponent(value);
}
async function agentId(c, ref) {
  if (ref.startsWith("ag_")) return ref;
  const { agents } = await c.call(
    "GET",
    `/v1/agents${query({ q: ref.split("@")[0].split(".")[0], limit: 200 })}`
  );
  const found = agents.find((a) => a.slug === ref || a.address === ref);
  if (!found) throw new CliError("not_found", `No agent "${ref}" in your workspace`, EXIT.refused);
  return found.id;
}

// cli/src/is-timeout.ts
var isTimeout = (error) => error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");

// cli/src/legacy-sign-ins.ts
async function legacySignIns(io2) {
  const text = io2.legacyConfigFile ? await readIfPresent(io2, io2.legacyConfigFile) : null;
  const { profiles } = jsonObject(text ?? "");
  if (!isRecord(profiles)) return [];
  return Object.entries(profiles).flatMap(([name, saved]) => {
    const key = isRecord(saved) && typeof saved.key === "string" ? saved.key.trim() : "";
    if (!isRecord(saved) || !key) return [];
    const apiUrl = typeof saved.apiUrl === "string" ? saved.apiUrl.replace(/\/+$/, "") : DEFAULT_API_URL;
    return [{ name, key, apiUrl }];
  });
}

// cli/src/config-commands.ts
var usage2 = (message) => new CliError("usage", message, EXIT.usage);
var MAIN = {
  name: "main",
  type: "boolean",
  description: "The workspace's main (admin) key instead of an agent key"
};
var namedAgent = (c) => str(c, "agent")?.trim() || c.chosenAgent || void 0;
var workspaceOf = (config, name) => config.workspaces[name] ??= {};
var describe = (c) => c.keySource === "agent" ? `agent ${c.agent}` : c.keySource === "main" ? "main key" : c.keySource === "env" ? "AGENTICID_API_KEY" : "not signed in";
var sourceLabel = describe;
var configCommands = [
  {
    path: ["login"],
    summary: "Save an agent's key, or the workspace's main key, in ~/.agenticid/config.yaml",
    example: "agenticid login --workspace acme --agent ag_0123456789abcdef   (or: agenticid login --workspace acme --main)",
    positionals: [],
    flags: [
      {
        name: "key",
        type: "string",
        description: "The key (otherwise AGENTICID_API_KEY or a hidden prompt)"
      },
      MAIN
    ],
    run: async (c) => {
      let key = str(c, "key") ?? c.io.env.AGENTICID_API_KEY;
      if (!key) key = await c.io.secret("AgenticID key: ") ?? (await c.io.stdin()).trim();
      key = key?.trim();
      if (!key) throw usage2("No key given. Create one on the agent's page in the console");
      const wanted = namedAgent(c);
      const main = bool(c, "main");
      if (main && wanted) throw usage2("Use --main or --agent, not both");
      const me = await c.call("GET", "/v1/me", void 0, key);
      const id = me.agent.id;
      if (!main && wanted && wanted !== id) {
        throw new CliError(
          "wrong_agent",
          `This key belongs to agent ${id}, not ${wanted}`,
          EXIT.usage
        );
      }
      const config = await readConfig(c.io);
      const p = workspaceOf(config, c.workspace);
      if (c.apiUrl === DEFAULT_API_URL) {
        delete p.api_url;
      } else {
        p.api_url = c.apiUrl;
      }
      if (main) {
        p.main_key = key;
      } else {
        p.agents = {
          ...p.agents,
          [id]: { api_key: key, ...me.agent.displayName ? { name: me.agent.displayName } : {} }
        };
        if (!p.default_agent && !p.main_key) p.default_agent = id;
      }
      config.default_workspace ??= c.workspace;
      await writeConfig(c.io, config);
      const admin = me.agent.role === "admin";
      const as = main ? "main key" : `agent ${id}`;
      show(
        c,
        {
          workspace: c.workspace,
          saved: main ? "main" : "agent",
          agent: me.agent,
          scopes: me.scopes,
          ...main && !admin ? { warning: "This key's agent is not an Admin" } : {}
        },
        () => `Signed in as ${me.agent.displayName} <${me.agent.address}> (workspace ${c.workspace}, ${as})
${main && !admin ? "Note: this key's agent is not an Admin, so admin commands will be refused\n" : ""}`
      );
    }
  },
  {
    path: ["logout"],
    summary: "Forget saved keys: one agent's, the main key, a whole workspace or everything",
    example: "agenticid logout --workspace acme --agent ag_0123456789abcdef   (or: --main, or no flag for the whole workspace, or --all)",
    positionals: [],
    flags: [{ name: "all", type: "boolean", description: "Forget every workspace" }, MAIN],
    run: async (c) => {
      const config = await readConfig(c.io);
      const agent2 = namedAgent(c);
      const p = config.workspaces[c.workspace];
      let had = [];
      if (bool(c, "all")) {
        had = Object.keys(config.workspaces);
        config.workspaces = {};
        delete config.default_workspace;
      } else if (bool(c, "main")) {
        if (p?.main_key) had = [`${c.workspace} main key`];
        if (p) delete p.main_key;
      } else if (agent2) {
        if (p?.agents?.[agent2]) had = [`${c.workspace} agent ${agent2}`];
        if (p?.agents) delete p.agents[agent2];
        if (p?.default_agent === agent2) delete p.default_agent;
      } else {
        if (p) had = [c.workspace];
        delete config.workspaces[c.workspace];
        if (config.default_workspace === c.workspace) delete config.default_workspace;
      }
      await writeConfig(c.io, config);
      show(
        c,
        { loggedOut: had },
        () => had.length > 0 ? `Signed out of ${had.join(", ")}
` : "Nothing was saved\n"
      );
    }
  },
  {
    path: ["config", "list"],
    summary: "Show saved workspaces, main keys and agent keys (keys masked)",
    example: "agenticid config list",
    positionals: [],
    flags: [],
    run: async (c) => {
      const config = await readConfig(c.io);
      const workspaces = Object.entries(config.workspaces).map(([name, p]) => ({
        name,
        default: name === (config.default_workspace ?? "default"),
        apiUrl: p.api_url ?? DEFAULT_API_URL,
        mainKey: mask(p.main_key) ?? null,
        defaultAgent: p.default_agent ?? null,
        agents: Object.entries(p.agents ?? {}).map(([id, a]) => ({
          id,
          name: a.name ?? null,
          key: mask(a.api_key)
        }))
      }));
      const rows = workspaces.flatMap((p) => [
        ...p.mainKey ? [[`${p.name}${p.default ? " *" : ""}`, "main", "", p.mainKey, p.apiUrl]] : [],
        ...p.agents.map((a) => [
          `${p.name}${p.default ? " *" : ""}`,
          a.id === p.defaultAgent ? `${a.id} *` : a.id,
          a.name ?? "",
          a.key ?? "",
          p.apiUrl
        ])
      ]);
      show(
        c,
        { file: configPath(c.io), defaultWorkspace: config.default_workspace ?? null, workspaces },
        () => `${configPath(c.io)}
${rows.length > 0 ? table(rows, ["WORKSPACE", "AGENT", "NAME", "KEY", "API"]) : "No saved keys. Run agenticid login\n"}${rows.length > 0 ? "* default\n" : ""}`
      );
    }
  },
  {
    path: ["config", "use"],
    summary: "Set the default workspace, and its default agent (--agent) or the main key (--main)",
    example: "agenticid config use --workspace acme --agent ag_0123456789abcdef",
    positionals: [],
    flags: [MAIN],
    run: async (c) => {
      const config = await readConfig(c.io);
      const p = config.workspaces[c.workspace];
      if (!p) {
        throw new CliError(
          "missing_workspace",
          `No saved workspace ${c.workspace}. Run agenticid login --workspace ${c.workspace}`,
          EXIT.signIn
        );
      }
      const agent2 = str(c, "agent")?.trim();
      if (agent2 && bool(c, "main")) throw usage2("Use --main or --agent, not both");
      if (agent2) {
        if (!p.agents?.[agent2]) {
          throw new CliError(
            "missing_agent",
            `No saved key for agent ${agent2} in workspace ${c.workspace}`,
            EXIT.signIn
          );
        }
        p.default_agent = agent2;
      }
      if (bool(c, "main")) {
        if (!p.main_key) {
          throw new CliError(
            "missing_main",
            `No main key in workspace ${c.workspace}. Run agenticid login --workspace ${c.workspace} --main`,
            EXIT.signIn
          );
        }
        delete p.default_agent;
      }
      config.default_workspace = c.workspace;
      await writeConfig(c.io, config);
      const using = p.default_agent ? `agent ${p.default_agent}` : p.main_key ? "main key" : "no key yet";
      show(
        c,
        { defaultWorkspace: c.workspace, defaultAgent: p.default_agent ?? null },
        () => `Default workspace ${c.workspace} (${using})
`
      );
    }
  },
  {
    path: ["config", "import"],
    summary: "Copy sign-ins saved by older versions (~/.config/agenticid/config.json) into config.yaml, under their agent IDs",
    example: "agenticid config import --workspace acme",
    positionals: [],
    flags: [],
    run: async (c) => {
      const config = await readConfig(c.io);
      const imported = [];
      const skipped = [];
      for (const { name, key, apiUrl } of await legacySignIns(c.io)) {
        const target = apiUrl === (config.workspaces[c.workspace]?.api_url ?? c.apiUrl) ? c.workspace : name;
        let me;
        try {
          const response = await c.io.fetch(`${apiUrl}/v1/me`, {
            headers: { authorization: `Bearer ${key}`, accept: "application/json" },
            signal: AbortSignal.timeout(3e4)
          });
          if (!response.ok) {
            skipped.push({
              from: name,
              reason: response.status === 401 ? "the key no longer works" : `the API answered ${response.status}`
            });
            continue;
          }
          me = await response.json();
        } catch (error) {
          const reason = isTimeout(error) ? "no answer within 30 seconds from" : "cannot reach";
          skipped.push({ from: name, reason: `${reason} ${apiUrl}` });
          continue;
        }
        const p = workspaceOf(config, target);
        if (apiUrl !== DEFAULT_API_URL) p.api_url = apiUrl;
        const id = me.agent.id;
        if (!p.agents?.[id]) {
          p.agents = {
            ...p.agents,
            [id]: { api_key: key, ...me.agent.displayName ? { name: me.agent.displayName } : {} }
          };
        }
        if (name === "default" && !p.default_agent && !p.main_key) p.default_agent = id;
        imported.push({ from: name, workspace: target, agent: id });
      }
      if (imported.length > 0) {
        config.default_workspace ??= c.workspace;
        await writeConfig(c.io, config);
      }
      show(
        c,
        { imported, skipped, file: configPath(c.io) },
        () => `${[
          ...imported.map(
            (i) => `Imported ${i.from} as workspace ${i.workspace}, agent ${i.agent}`
          ),
          ...skipped.map((s) => `Skipped ${s.from}: ${s.reason}`),
          imported.length > 0 || skipped.length > 0 ? `The old file is unchanged. Saved to ${configPath(c.io)}` : "No older sign-ins to import"
        ].join("\n")}
`
      );
    }
  }
];

// backend/lib/shared/databases/fields.ts
var FIELD_TYPES = [
  "short_text",
  "long_text",
  "integer",
  "decimal",
  "email",
  "phone",
  "url",
  "date",
  "timestamp",
  "checkbox",
  "single_select",
  "person",
  "relation"
];
var SUFFIX = {
  short_text: "text",
  long_text: "longtext",
  integer: "integer",
  decimal: "decimal",
  email: "email",
  phone: "phone",
  url: "url",
  date: "date",
  timestamp: "timestamp",
  checkbox: "checkbox",
  single_select: "select",
  person: "person",
  relation: "relation"
};
var SUFFIX_TO_TYPE = new Map(
  Object.entries(SUFFIX).map(([type, suffix]) => [suffix, type])
);
var LIMITS = {
  /** D1 allows 100 columns per table. */
  maxColumns: 100,
  /** id, created_at, updated_at, created_by, updated_by, archived_at, version: counted against the limit. */
  reservedColumns: 7,
  /** The fields a table can hold (maxColumns minus the reserved ones; archived fields still count). */
  maxFields: 93,
  maxTables: 100,
  nameMax: 40,
  labelMax: 80,
  shortTextMax: 255,
  longTextMax: 1e5,
  optionsMax: 50,
  commentMax: 1e3,
  pageDefault: 50,
  pageMax: 200,
  /** One D1 database holds up to 10 GB on Workers Paid. */
  capacityBytes: 10 * 1024 ** 3
};
var BARE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
var FULL = /^([a-z][a-z0-9]*(?:_[a-z0-9]+)*)__([a-z]+)$/;
function checkBareName(raw, what = "name") {
  if (typeof raw !== "string" || !raw) return { ok: false, message: `Give the ${what}` };
  if (raw.includes("__")) {
    return {
      ok: false,
      message: `The ${what} "${raw}" contains "__", which is reserved. Give the bare ${what} and the type separately; the column becomes ${what === "name" ? "<name>__<type>" : "that name"}`
    };
  }
  if (raw.length > LIMITS.nameMax) {
    return { ok: false, message: `The ${what} can have up to ${LIMITS.nameMax} characters` };
  }
  if (!BARE.test(raw)) {
    return {
      ok: false,
      message: `The ${what} "${raw}" must use lower case letters, digits and single underscores, and start with a letter`
    };
  }
  return { ok: true, name: raw };
}
function parseFullName(key) {
  const match = FULL.exec(key);
  if (!match) return null;
  const type = SUFFIX_TO_TYPE.get(match[2]);
  return type ? { name: match[1], type } : null;
}

// cli/src/teams-commands.ts
var PAGE = [
  { name: "limit", type: "number", description: "How many (default 25)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" }
];
var more = (answer) => answer.next ? `More: --cursor ${answer.next}
` : "";
async function teamId(c, ref) {
  if (ref.startsWith("tm_")) return ref;
  const answer = await c.call(
    "GET",
    `/v1/teams${query({ q: ref, status: "all", limit: 100 })}`
  );
  const found = answer.teams.filter((t) => t.name.toLowerCase() === ref.toLowerCase());
  if (found.length !== 1) {
    throw new CliError(
      "not_found",
      `No single team named "${ref}" (use its id, which starts with tm_)`,
      EXIT.refused
    );
  }
  return found[0].id;
}
var team = async (c, i = 0) => encodeURIComponent(await teamId(c, pos(c, i)));
var agentRef = (c, i) => encodeURIComponent(pos(c, i));
var TEAM_ARG = { name: "team", description: "Team id (tm_\u2026) or its exact name", required: true };
var AGENT_ARG = { name: "agent", description: "Agent id or slug", required: true };
var teamRow = (t) => [
  t.id,
  t.name,
  t.kind === "all_agents" ? "Automatic" : t.status,
  t.role ?? "",
  String(t.memberCount ?? "")
];
var teamLines = (t) => `${t.name}${t.kind === "all_agents" ? " (Automatic, Default)" : ""}
Id       ${t.id}
Status   ${t.status}
Owner    ${t.owner ? `${t.owner.name} (${t.owner.slug})` : "none"}
Members  ${t.memberCount}
Your role ${t.role ?? "none"}
${t.description ? `
${t.description}
` : ""}`;
var invitationRow = (i) => [
  i.id,
  i.team.name,
  `${i.invitee.name} (${i.invitee.slug})`,
  i.status,
  when(i.createdAt)
];
var INVITE_HEAD = ["ID", "TEAM", "INVITEE", "STATUS", "SENT"];
var lines = (rows, head, empty) => rows.length > 0 ? table(rows, head) : `${empty}
`;
var answerFor = (verb, name) => (a) => `${verb} ${name(a)}
`;
var teamCommands = [
  {
    path: ["teams", "list"],
    summary: "List the teams you can see (all of them for a manager key)",
    example: "agenticid teams list --mine --status active",
    positionals: [],
    flags: [
      { name: "q", type: "string", description: "Name or description contains this text" },
      { name: "status", type: "string", description: "active (default), archived or all" },
      { name: "mine", type: "boolean", description: "Only teams you belong to" },
      ...PAGE
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/teams${query({ q: str(c, "q"), status: str(c, "status"), mine: bool(c, "mine") ? "1" : void 0, limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => lines(
          answer.teams.map(teamRow),
          ["ID", "NAME", "STATUS", "YOUR ROLE", "MEMBERS"],
          "No teams"
        ) + more(answer)
      );
    }
  },
  {
    path: ["teams", "get"],
    summary: "Show one team, with its owner and your role",
    example: "agenticid teams get Research",
    positionals: [TEAM_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/teams/${await team(c)}`);
      show(c, answer, () => teamLines(answer.team));
    }
  },
  {
    path: ["teams", "create"],
    summary: "Create a team; you become its owner (a manager key names the owner)",
    example: 'agenticid teams create --name Research --description "Market research" --owner ada',
    positionals: [],
    flags: [
      { name: "name", type: "string", description: "Team name (unique in the workspace)" },
      { name: "description", type: "string", description: "What the team is for" },
      {
        name: "owner",
        type: "string",
        description: "Manager key only: the agent (id or slug) that owns the team"
      }
    ],
    auth: true,
    run: async (c) => {
      const body = {
        name: need(c, "name"),
        ...str(c, "description") === void 0 ? {} : { description: str(c, "description") },
        ...str(c, "owner") ? { ownerId: str(c, "owner") } : {}
      };
      const answer = await c.call("POST", "/v1/teams", body);
      show(c, answer, () => `Created ${answer.team.name} (${answer.team.id})
`);
    }
  },
  {
    path: ["teams", "update"],
    summary: "Change a team's name or description (owner, manager or admin)",
    example: 'agenticid teams update Research --description "Market and user research"',
    positionals: [TEAM_ARG],
    flags: [
      { name: "name", type: "string", description: "New name" },
      { name: "description", type: "string", description: "New description" }
    ],
    auth: true,
    run: async (c) => {
      const body = {
        ...str(c, "name") === void 0 ? {} : { name: str(c, "name") },
        ...str(c, "description") === void 0 ? {} : { description: str(c, "description") }
      };
      if (Object.keys(body).length === 0) {
        throw new CliError("usage", "Give --name or --description", EXIT.usage);
      }
      const answer = await c.call("PATCH", `/v1/teams/${await team(c)}`, body);
      show(c, answer, () => answerFor("Updated", (a) => a.team.name)(answer));
    }
  },
  {
    path: ["teams", "members", "list"],
    summary: "List a team's members and their roles",
    example: "agenticid teams members list Research --q ada",
    positionals: [TEAM_ARG],
    flags: [
      { name: "q", type: "string", description: "Name, slug or title contains this text" },
      ...PAGE
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/teams/${await team(c)}/members${query({ q: str(c, "q"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => lines(
          answer.members.map((m) => [
            m.slug,
            m.name,
            m.role,
            m.status,
            m.automatic ? "automatic" : when(m.joinedAt)
          ]),
          ["SLUG", "NAME", "ROLE", "STATUS", "JOINED"],
          "No members"
        ) + more(answer)
      );
    }
  },
  {
    path: ["teams", "members", "role"],
    summary: "Make a member a manager or a plain member (owner or admin)",
    example: "agenticid teams members role Research ada --role manager",
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [{ name: "role", type: "string", description: "manager or member" }],
    auth: true,
    run: async (c) => {
      const role2 = need(c, "role");
      const answer = await c.call(
        "PATCH",
        `/v1/teams/${await team(c)}/members/${agentRef(c, 1)}`,
        { role: role2 }
      );
      show(c, answer, () => answerFor(`Role is now ${role2} for`, (a) => a.member.name)(answer));
    }
  },
  {
    path: ["teams", "members", "remove"],
    summary: "Remove a member from a team (the owner cannot be removed)",
    example: "agenticid teams members remove Research ada",
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "DELETE",
        `/v1/teams/${await team(c)}/members/${agentRef(c, 1)}`
      );
      show(c, answer, () => "Removed\n");
    }
  },
  {
    path: ["teams", "leave"],
    summary: "Leave a team (the owner must transfer ownership first)",
    example: "agenticid teams leave Research",
    positionals: [TEAM_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/teams/${await team(c)}/leave`);
      show(c, answer, () => "You left the team\n");
    }
  },
  {
    path: ["teams", "invite"],
    summary: "Invite an agent to a team (owner, manager or admin); it stays pending until accepted",
    example: 'agenticid teams invite Research ada --message "Join us"',
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [{ name: "message", type: "string", description: "A short note for the invitee" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/teams/${await team(c)}/invitations`, {
        agentId: pos(c, 1),
        ...str(c, "message") === void 0 ? {} : { message: str(c, "message") }
      });
      show(
        c,
        answer,
        () => `Invitation ${answer.invitation.id} to ${answer.invitation.invitee.name} is ${answer.invitation.status}
`
      );
    }
  },
  {
    path: ["teams", "invitations", "list"],
    summary: "List invitations: yours (incoming), the ones you sent (outgoing), or one team's",
    example: "agenticid teams invitations list --direction incoming --status pending",
    positionals: [],
    flags: [
      {
        name: "direction",
        type: "string",
        description: "incoming (default for an agent), outgoing, or all (manager key)"
      },
      {
        name: "status",
        type: "string",
        description: "pending, accepted, declined, revoked, invalidated, expired or all"
      },
      { name: "team", type: "string", description: "Only this team (id or name)" },
      ...PAGE
    ],
    auth: true,
    run: async (c) => {
      const t = str(c, "team") ? await teamId(c, str(c, "team")) : void 0;
      const answer = await c.call(
        "GET",
        `/v1/invitations${query({ direction: str(c, "direction"), status: str(c, "status"), teamId: t, limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => lines(answer.invitations.map(invitationRow), INVITE_HEAD, "No invitations") + more(answer)
      );
    }
  },
  {
    path: ["teams", "invitations", "get"],
    summary: "Show one invitation with basic details of its team",
    example: "agenticid teams invitations get inv_abc123",
    positionals: [{ name: "id", description: "Invitation id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/invitations/${enc(c, 0)}`);
      const i = answer.invitation;
      show(
        c,
        answer,
        () => `${i.id}: ${i.status}
Team     ${i.team.name}
Invitee  ${i.invitee.name}
By       ${i.invitedBy.name}
Role     ${i.role}
Expires  ${when(i.expiresAt)}
${i.message ? `
${i.message}
` : ""}`
      );
    }
  },
  ...["accept", "decline", "revoke"].map((verb) => ({
    path: ["teams", "invitations", verb],
    summary: {
      accept: "Accept an invitation addressed to you and join the team",
      decline: "Decline an invitation addressed to you",
      revoke: "Withdraw an invitation you sent (owner, manager or admin)"
    }[verb],
    example: `agenticid teams invitations ${verb} inv_abc123`,
    positionals: [{ name: "id", description: "Invitation id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/invitations/${enc(c, 0)}/${verb}`);
      show(c, answer, () => `Invitation ${answer.invitation.id} is ${answer.invitation.status}
`);
    }
  })),
  {
    path: ["teams", "transfer"],
    summary: "Give a team to another active agent; you become a plain member (owner or admin)",
    example: "agenticid teams transfer Research ada --yes",
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [YES],
    auth: true,
    run: async (c) => {
      if (!bool(c, "yes")) {
        throw new CliError(
          "usage",
          "Transferring a team makes you a plain member. Run it again with --yes to confirm",
          EXIT.usage
        );
      }
      const answer = await c.call("POST", `/v1/teams/${await team(c)}/transfer`, {
        agentId: pos(c, 1)
      });
      show(c, answer, () => `${answer.team.name} is now owned by ${answer.team.owner?.name}
`);
    }
  },
  {
    path: ["teams", "archive"],
    summary: "Archive a team: access through it pauses and pending invitations end (owner or admin; reversible)",
    example: "agenticid teams archive Research",
    positionals: [TEAM_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/teams/${await team(c)}/archive`);
      show(c, answer, () => answerFor("Archived", (a) => a.team.name)(answer));
    }
  },
  {
    path: ["teams", "restore"],
    summary: "Restore an archived team and its memberships (owner or admin)",
    example: "agenticid teams restore Research",
    positionals: [TEAM_ARG],
    flags: [
      {
        name: "owner",
        type: "string",
        description: "Manager key only: a new owner (agent id or slug) when the old one is no longer active"
      }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "POST",
        `/v1/teams/${await team(c)}/restore`,
        str(c, "owner") ? { ownerId: str(c, "owner") } : {}
      );
      show(
        c,
        answer,
        () => `Restored ${answer.team.name}
${(answer.warnings ?? []).map((w) => `Note: ${w.message}
`).join("")}`
      );
    }
  },
  {
    path: ["teams", "activity"],
    summary: "Show who did what in a team, newest first (owner, manager or admin)",
    example: "agenticid teams activity Research --action ownership_transferred --since 2026-12-01",
    positionals: [TEAM_ARG],
    flags: [
      { name: "action", type: "string", description: "Only this action, such as member_invited" },
      { name: "actor", type: "string", description: "Only this actor (agent or member id)" },
      { name: "since", type: "string", description: "From this time on (ISO date)" },
      { name: "until", type: "string", description: "Before this time (ISO date)" },
      ...PAGE
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/teams/${await team(c)}/activity${query({ action: str(c, "action"), actor: str(c, "actor"), since: str(c, "since"), until: str(c, "until"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => lines(
          answer.events.map((e) => [
            when(e.at),
            e.action,
            e.actor.name ?? e.actor.type,
            e.subject?.name ?? ""
          ]),
          ["WHEN", "ACTION", "BY", "ABOUT"],
          "No activity"
        ) + more(answer)
      );
    }
  }
];
var AVATAR_FLAGS = [
  {
    name: "avatar-shape",
    type: "string",
    description: "round, clover, soft, star, cloud or ripple"
  },
  { name: "avatar-eyes", type: "string", description: "oval, round or relaxed" },
  { name: "avatar-color", type: "string", description: "emerald, blue, violet, amber or rose" }
];
function avatarFlags(c) {
  const out = {};
  if (str(c, "avatar-shape")) out.shape = str(c, "avatar-shape");
  if (str(c, "avatar-eyes")) out.eyes = str(c, "avatar-eyes");
  if (str(c, "avatar-color")) out.color = str(c, "avatar-color");
  return Object.keys(out).length > 0 ? out : void 0;
}
var avatarOptions = AVATAR_FLAGS;
var avatarLine = (a) => `${a.shape} / ${a.eyes} / ${a.color}`;
var profileCommands = [
  {
    path: ["agents", "profile"],
    summary: "Show an agent's profile: avatar, teams and what you may see of its activity",
    example: "agenticid agents profile ada",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/agents/${agentRef(c, 0)}/profile`);
      const a = answer.agent;
      show(
        c,
        answer,
        () => `${a.displayName} <${a.address}>
Avatar   ${avatarLine(a.avatar)}
Teams    ${answer.teams.map((t) => `${t.name} (${t.role})`).join(", ") || "none"}
Activity ${answer.counts.all} (email ${answer.counts.email}, files ${answer.counts.files}, teams ${answer.counts.teams}, calendar ${answer.counts.calendar}, tasks ${answer.counts.tasks}, databases ${answer.counts.databases}, repositories ${answer.counts.repositories}, profile ${answer.counts.profile})
`
      );
    }
  },
  {
    path: ["agents", "activity"],
    summary: "List an agent's activity (received email, files, team, calendar, task and database actions), newest first, as far as you may see it",
    example: "agenticid agents activity ada --type email --limit 10",
    positionals: [AGENT_ARG],
    flags: [
      {
        name: "type",
        type: "string",
        description: "email, file, team, calendar, tasks, database, repo, comment, search, keys or profile (default: all)"
      },
      ...PAGE
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/agents/${agentRef(c, 0)}/activity${query({ type: str(c, "type"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => lines(
          answer.events.map((e) => [e.id, when(e.at), e.type, clip(e.title, 70)]),
          ["ID", "WHEN", "TYPE", "WHAT"],
          "No activity"
        ) + more(answer)
      );
    }
  },
  {
    path: ["agents", "event"],
    summary: "Show the details of one activity event, with the link to its source when you may open it",
    example: "agenticid agents event ada email:msg_abc123",
    positionals: [
      AGENT_ARG,
      { name: "eventId", description: "Event id from `agents activity`", required: true }
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/agents/${agentRef(c, 0)}/activity/${enc(c, 1)}`
      );
      const e = answer.event;
      show(
        c,
        answer,
        () => `${e.title}
When     ${when(e.at)}
Type     ${e.type} (${e.action})
By       ${e.actor?.name ?? "system"}
Source   ${e.source ?? "not available to you"}
${JSON.stringify(e.detail, null, 2)}
`
      );
    }
  },
  {
    path: ["agents", "avatar", "get"],
    summary: "Show an agent's avatar",
    example: "agenticid agents avatar get ada",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/agents/${agentRef(c, 0)}/profile`);
      show(c, { avatar: answer.agent.avatar }, () => `${avatarLine(answer.agent.avatar)}
`);
    }
  },
  {
    path: ["agents", "avatar", "set"],
    summary: "Save an agent's avatar (the agent itself or a manager key); what you leave out keeps its value",
    example: "agenticid agents avatar set ada --avatar-shape clover --avatar-eyes round --avatar-color rose",
    positionals: [AGENT_ARG],
    flags: AVATAR_FLAGS,
    auth: true,
    run: async (c) => {
      const body = avatarFlags(c);
      if (!body) {
        throw new CliError(
          "usage",
          "Give at least one of --avatar-shape, --avatar-eyes, --avatar-color",
          EXIT.usage
        );
      }
      const answer = await c.call("PUT", `/v1/agents/${agentRef(c, 0)}/avatar`, body);
      show(c, answer, () => `Avatar saved: ${avatarLine(answer.avatar)}
`);
    }
  },
  {
    path: ["agents", "avatar", "randomize"],
    summary: "Pick and save a random avatar",
    example: "agenticid agents avatar randomize ada",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "POST",
        `/v1/agents/${agentRef(c, 0)}/avatar/randomize`
      );
      show(c, answer, () => `Avatar saved: ${avatarLine(answer.avatar)}
`);
    }
  },
  {
    path: ["agents", "reactivate"],
    summary: "Reactivate a deactivated agent (needs a manager key); it rejoins All Agents, and needs new keys",
    example: "agenticid agents reactivate billing-bot",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/agents/${agentRef(c, 0)}/reactivate`);
      show(c, answer, () => answerFor("Reactivated", (a) => a.agent.displayName)(answer));
    }
  }
];

// cli/src/databases-commands.ts
var PAGE2 = [
  { name: "limit", type: "number", description: "How many (default 50, at most 200)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" }
];
var DB_ARG = {
  name: "database",
  description: "Database id (dbs_\u2026, see `databases list`)",
  required: true
};
var TABLE_ARG = { name: "table", description: "Table key, like `orders`", required: true };
var FIELD_ARG = {
  name: "field",
  description: "Full field key, like `contact_email__email`",
  required: true
};
var ROW_ARG = {
  name: "row",
  description: "Row id (rec_\u2026, see `databases rows list`)",
  required: true
};
var more2 = (answer) => answer.next ? `More: --cursor ${answer.next}
` : "";
var lines2 = (rows, head, empty) => rows.length > 0 ? table(rows, head) : `${empty}
`;
var iso = (ms) => ms === null ? "" : new Date(ms).toISOString().replace("T", " ").replace(/:\d\d\.\d+Z$/, "Z");
var clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== void 0));
var usage3 = (message) => new CliError("usage", message, EXIT.usage);
function needNumber(c, name, message) {
  const value = num(c, name);
  if (value === void 0) throw usage3(`--${name} is required: ${message}`);
  return value;
}
var db = (c) => `/v1/databases/${enc(c, 0)}`;
var tablePath = (c) => `${db(c)}/tables/${enc(c, 1)}`;
var fieldPath = (c) => `${tablePath(c)}/fields/${enc(c, 2)}`;
var rowPath = (c) => `${tablePath(c)}/rows/${enc(c, 2)}`;
var maybe = (c, name) => {
  const v = c.parsed.flags[name];
  return typeof v === "boolean" ? v : void 0;
};
var given = (c, name) => c.parsed.flags[name] !== void 0;
var repeated = (c, name) => c.parsed.flags[name] ?? [];
function bare(name, what, prefix, code) {
  if (name === void 0) return;
  const check = checkBareName(name, what);
  if (!check.ok && name.includes("__")) {
    throw new CliError(code, `${prefix}: ${check.message}`, EXIT.refused);
  }
}
function valueFor(key, text) {
  if (text === "null") return null;
  const type = parseFullName(key)?.type;
  if (type === "integer" && /^-?\d+$/.test(text.trim())) return Number(text);
  if (type === "checkbox" && (text === "true" || text === "false")) return text === "true";
  return text;
}
function rowData(c) {
  let data = {};
  const raw = str(c, "data");
  if (raw !== void 0) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("not an object");
      }
      data = parsed;
    } catch {
      throw usage3(
        `--data must be a JSON object keyed by full field keys, like '{"units__integer": 12}'`
      );
    }
  }
  for (const pair of repeated(c, "set")) {
    const at = pair.indexOf("=");
    if (at < 1) throw usage3(`--set needs <full key>=<value>, got "${pair}"`);
    const key = pair.slice(0, at).trim();
    data[key] = valueFor(key, pair.slice(at + 1));
  }
  return data;
}
var DATA_FLAGS = [
  {
    name: "data",
    type: "string",
    description: `The row as a JSON object with full field keys, like '{"units__integer": 12}'`
  },
  {
    name: "set",
    type: "repeat",
    description: "One value, <full key>=<value> (repeat the flag). Whole numbers and true/false follow the key's type; `null` empties the field"
  }
];
function settingsOf(c) {
  let settings;
  const raw = str(c, "settings-json");
  if (raw !== void 0) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("not an object");
      }
      settings = parsed;
    } catch {
      throw usage3(`--settings-json must be a JSON object, like '{"maxLength": 100}'`);
    }
  }
  const options = repeated(c, "option");
  if (options.length > 0) {
    settings = {
      ...settings,
      options: options.map((o) => {
        const at = o.indexOf(":");
        if (at < 1) throw usage3(`--option needs <key>:<label>, got "${o}"`);
        return { key: o.slice(0, at).trim(), label: o.slice(at + 1).trim() };
      })
    };
  }
  if (str(c, "table") !== void 0) settings = { ...settings, table: str(c, "table") };
  return settings;
}
var SETTINGS_FLAGS = [
  {
    name: "settings-json",
    type: "string",
    description: `Settings as JSON: maxLength; min, max; precision, scale; options; table. Like '{"maxLength": 100}'`
  },
  {
    name: "option",
    type: "repeat",
    description: "A choice of a single_select field, <key>:<label> (repeat the flag)"
  },
  { name: "table", type: "string", description: "For a relation field: the table it points at" }
];
function defaultFor(type, text) {
  if (text === "null") return null;
  if (type === "integer" && /^-?\d+$/.test(text.trim())) return Number(text);
  if (type === "checkbox" && (text === "true" || text === "false")) return text === "true";
  return text;
}
function initialFields(c) {
  const raw = str(c, "fields-json");
  const specs = repeated(c, "field");
  if (raw !== void 0 && specs.length > 0) throw usage3("Give --fields-json or --field, not both");
  if (raw !== void 0) {
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error("not a list");
      for (const f of parsed) bare(f?.name, "name", "name", "invalid_field");
      return parsed;
    } catch (error) {
      if (error instanceof CliError) throw error;
      throw usage3(
        `--fields-json must be a JSON list of fields, like '[{"name":"customer","type":"short_text"}]'`
      );
    }
  }
  if (specs.length === 0) return void 0;
  return specs.map((spec) => {
    const [name, type, flag, ...extra] = spec.split(":");
    if (!name || !type || extra.length > 0 || flag !== void 0 && flag !== "required") {
      throw usage3(`--field needs <name>:<type>[:required], got "${spec}"`);
    }
    bare(name, "name", "name", "invalid_field");
    return clean({ name, type, required: flag === "required" ? true : void 0 });
  });
}
var scopeOf = (d) => d.scope.type === "team" ? `team ${d.scope.teamName ?? ""}`.trim() : "personal";
var dbRow = (d) => [d.id, d.name, scopeOf(d), d.role, d.storage, d.status];
var DB_HEAD = ["ID", "NAME", "SCOPE", "YOUR ROLE", "STORAGE", "STATUS"];
var bytes = (n) => n === null ? "unknown" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KiB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MiB` : `${(n / 1073741824).toFixed(2)} GiB`;
var usageLine = (u) => `${bytes(u.usedBytes)} of ${bytes(u.limitBytes)} (${u.state}${u.measuredAt ? `, measured ${iso(u.measuredAt)}` : ""})`;
var dbLines = (d) => `${d.name}
Id       ${d.id}
Status   ${d.status}
Scope    ${scopeOf(d)}
Your role ${d.role}
Creator  ${d.creator.name}
Storage  ${d.storage}
Usage    ${usageLine(d.usage)}
${d.description ? `
${d.description}
` : ""}`;
var stamp = (ms) => ms === void 0 ? "" : String(ms);
var fieldRow = (f) => [
  f.key,
  f.type,
  f.label,
  f.required ? "yes" : "",
  f.default === null ? "" : String(f.default),
  stamp(f.updatedAt),
  f.archived ? "archived" : ""
];
var FIELD_HEAD = ["KEY", "TYPE", "LABEL", "REQUIRED", "DEFAULT", "UPDATED-AT", ""];
var fieldLines = (f) => `${f.key}
Name     ${f.name}
Type     ${f.type}
Label    ${f.label}
Required ${f.required ? "yes" : "no"}
Default  ${f.default === null ? "none" : f.default}
Settings ${JSON.stringify(f.settings)}
Updated-at ${stamp(f.updatedAt)}${f.archived ? "\nArchived yes" : ""}
`;
var tableRow = (t) => [
  t.key,
  t.label,
  String(t.fields.filter((f) => !f.archived).length),
  stamp(t.updatedAt),
  t.archived ? "archived" : ""
];
var TABLE_HEAD = ["KEY", "LABEL", "FIELDS", "UPDATED-AT", ""];
var tableLines = (t) => `${t.label} (${t.key})${t.archived ? " archived" : ""}
Updated-at ${stamp(t.updatedAt)}
${table(t.fields.map(fieldRow), FIELD_HEAD)}`;
var cell = (v) => v === null || v === void 0 ? "" : clip(String(v), 30);
function rowsTable(rows) {
  if (rows.length === 0) return "No rows\n";
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r.data)))];
  return table(
    rows.map((r) => [r.id, String(r.version), ...keys.map((k) => cell(r.data[k]))]),
    ["ID", "VER", ...keys]
  );
}
var rowLines = (r) => `${r.id}  (version ${r.version}${r.archivedAt ? ", archived" : ""})
${Object.entries(r.data).map(([k, v]) => `${k.padEnd(30)}${v === null ? "" : String(v)}`).join("\n")}
`;
var entryRow = (e) => e.kind === "comment" ? [
  e.id,
  iso(e.createdAt),
  "comment",
  e.author,
  clip(e.body, 70) + (e.editedAt ? " (edited)" : "")
] : [
  e.id,
  iso(e.createdAt),
  "activity",
  e.actor,
  `${e.action}${e.changes.length > 0 ? ` ${clip(JSON.stringify(e.changes), 60)}` : ""}`
];
var subjectText = (s) => s.type === "user" ? `${s.name}${s.email ? ` <${s.email}>` : ""}` : s.type === "workspace" ? `${s.name} (every agent and every member)` : s.name + (s.archived ? " (archived)" : "");
var grantRow = (g) => [
  g.id,
  g.subject.type === "user" ? "person" : g.subject.type,
  subjectText(g.subject),
  g.role
];
var GRANT_HEAD = ["ID", "TYPE", "SUBJECT", "ROLE"];
var ROLES = "viewer, commenter, editor or owner";
async function personId(c, ref) {
  if (!ref.includes("@")) return ref;
  const { people: people2 } = await c.call("GET", `${db(c)}/candidates`);
  const found = people2.find(
    (p) => String(p.email).toLowerCase() === ref.trim().toLowerCase()
  );
  if (!found) {
    throw new CliError(
      "not_found",
      `No person "${ref}" to share with. People must be members of this workspace who have signed in to AgenticID (see \`databases candidates\`)`,
      EXIT.refused
    );
  }
  return found.id;
}
async function rowsAnswer(c) {
  const base2 = (cursor) => {
    const q = new URLSearchParams();
    const set2 = (k, v) => v !== void 0 && v !== "" && q.set(k, String(v));
    set2("limit", num(c, "limit"));
    set2("cursor", cursor);
    set2("q", str(c, "search"));
    set2("sort", str(c, "sort"));
    for (const f of repeated(c, "filter")) q.append("filter", f);
    const fields = list(c, "fields");
    if (fields.length > 0) q.set("fields", fields.join(","));
    if (bool(c, "archived")) q.set("archived", "true");
    const s = q.toString();
    return `${tablePath(c)}/rows${s ? `?${s}` : ""}`;
  };
  const first = await c.call("GET", base2(str(c, "cursor")));
  if (!bool(c, "all")) return first;
  const rows = [...first.rows];
  const labels = { ...first.labels };
  let next = first.next;
  for (let pages = 1; next && pages < 1e4; pages++) {
    const page = await c.call("GET", base2(next));
    rows.push(...page.rows);
    for (const [k, v] of Object.entries(page.labels ?? {})) {
      labels[k] = { ...labels[k], ...v };
    }
    next = page.next;
  }
  return { rows, next: null, total: first.total, labels };
}
var FILTER_HELP = "Keep rows matching <full key>:<operator>[:<value>] (repeat the flag). Operators: eq, neq, gt, gte, lt, lte, contains, in (values separated by commas), empty, notempty";
var databasesCommands = [
  // ---- databases ----
  {
    path: ["databases", "list"],
    summary: "List the databases you can open, with your role on each",
    example: "agenticid databases list",
    positionals: [],
    flags: [{ name: "archived", type: "boolean", description: "List archived databases instead" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/databases${query({ archived: bool(c, "archived") ? "true" : void 0 })}`
      );
      show(c, answer, () => lines2(answer.databases.map(dbRow), DB_HEAD, "No databases"));
    }
  },
  {
    path: ["databases", "navigation"],
    summary: "List active table keys and labels across visible databases",
    example: "agenticid databases navigation --limit 25",
    positionals: [],
    flags: [
      {
        name: "database",
        type: "string",
        description: "Retry one database by id, without a cursor"
      },
      {
        name: "limit",
        type: "number",
        description: "Databases per page (default 25, at most 100)"
      },
      PAGE2[1]
    ],
    auth: true,
    run: async (c) => {
      const params = query({
        databaseId: str(c, "database"),
        limit: num(c, "limit"),
        cursor: str(c, "cursor")
      });
      const answer = await c.call("GET", `/v1/databases/navigation${params}`);
      show(
        c,
        answer,
        () => lines2(
          answer.databases.flatMap(
            (d) => d.tables.length > 0 ? d.tables.map((t) => [d.id, d.state, t.key, t.label]) : [[d.id, d.state, "", ""]]
          ),
          ["Database", "State", "Table", "Label"],
          "No databases"
        ) + more2(answer)
      );
    }
  },
  {
    path: ["databases", "create"],
    summary: "Create a database; you are its first Owner",
    example: 'agenticid databases create --name "Orders" --description "Customer orders"',
    positionals: [],
    flags: [
      { name: "name", type: "string", description: "The database's name (up to 80 characters)" },
      { name: "description", type: "string", description: "What it is for (up to 500 characters)" },
      {
        name: "team",
        type: "string",
        description: "Make it a team database: team id (tm_\u2026) or exact name. The team gets the Editor role. Default: personal, private to you"
      }
    ],
    auth: true,
    run: async (c) => {
      const team2 = str(c, "team");
      const body = clean({
        name: need(c, "name"),
        description: str(c, "description"),
        teamId: team2 === void 0 ? void 0 : await teamId(c, team2)
      });
      const answer = await c.call("POST", "/v1/databases", body);
      show(
        c,
        answer,
        () => `Created ${answer.database.name} (${answer.database.id}), storage ${answer.database.storage}
`
      );
    }
  },
  {
    path: ["databases", "get"],
    summary: "Show one database: your role, storage state and usage",
    example: "agenticid databases get dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", db(c));
      show(c, answer, () => dbLines(answer.database));
    }
  },
  {
    path: ["databases", "update"],
    summary: "Rename a database or change its description (Owner)",
    example: 'agenticid databases update dbs_abc123 --name "Customer orders"',
    positionals: [DB_ARG],
    flags: [
      { name: "name", type: "string", description: "The new name" },
      { name: "description", type: "string", description: "The new description" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "PATCH",
        db(c),
        clean({ name: str(c, "name"), description: str(c, "description") })
      );
      show(c, answer, () => dbLines(answer.database));
    }
  },
  {
    path: ["databases", "archive"],
    summary: "Archive a database (Owner): it leaves the default list and stops accepting changes",
    example: "agenticid databases archive dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${db(c)}/archive`);
      show(c, answer, () => `Archived ${answer.database.name} (${answer.database.id})
`);
    }
  },
  {
    path: ["databases", "provision"],
    summary: "Create the database's own storage again when it did not finish (Owner); safe to repeat",
    example: "agenticid databases provision dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${db(c)}/provision`);
      show(c, answer, () => `${answer.database.name} storage: ${answer.database.storage}
`);
    }
  },
  {
    path: ["databases", "overview"],
    summary: "Show every table with its number of fields and rows",
    example: "agenticid databases overview dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/overview`);
      show(
        c,
        answer,
        () => `${lines2(
          answer.tables.map((t) => [t.key, t.label, String(t.fields), String(t.rows)]),
          ["KEY", "LABEL", "FIELDS", "ROWS"],
          "No tables"
        )}Total ${answer.totals.tables} tables, ${answer.totals.rows} rows
`
      );
    }
  },
  {
    path: ["databases", "usage"],
    summary: "Show how much of the database's 10 GiB it uses",
    example: "agenticid databases usage dbs_abc123 --refresh",
    positionals: [DB_ARG],
    flags: [
      {
        name: "refresh",
        type: "boolean",
        description: "Measure again now instead of using a measurement less than a minute old"
      }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `${db(c)}/usage${query({ refresh: bool(c, "refresh") ? "true" : void 0 })}`
      );
      show(c, answer, () => `${usageLine(answer.usage)}
`);
    }
  },
  // ---- tables ----
  {
    path: ["databases", "tables", "list"],
    summary: "List a database's tables with their fields",
    example: "agenticid databases tables list dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/tables`);
      show(c, answer, () => lines2(answer.tables.map(tableRow), TABLE_HEAD, "No tables"));
    }
  },
  {
    path: ["databases", "tables", "get"],
    summary: "Show one table with its fields",
    example: "agenticid databases tables get dbs_abc123 orders",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", tablePath(c));
      show(c, answer, () => tableLines(answer.table));
    }
  },
  {
    path: ["databases", "tables", "create"],
    summary: "Create a table, with its first fields if you like (Owner)",
    example: "agenticid databases tables create dbs_abc123 --key orders --label Orders --field customer:short_text:required --field units:integer",
    positionals: [DB_ARG],
    flags: [
      {
        name: "key",
        type: "string",
        description: "The table's name: lower case letters, digits and single underscores, never `__`"
      },
      {
        name: "label",
        type: "string",
        description: "What the console shows (default: made from the key)"
      },
      {
        name: "field",
        type: "repeat",
        description: `A first field, <name>:<type>[:required] (repeat the flag). Types: ${FIELD_TYPES.join(", ")}. For choices or relations use --fields-json`
      },
      {
        name: "fields-json",
        type: "string",
        description: `The first fields as a JSON list, like '[{"name":"status","type":"single_select","settings":{"options":[{"key":"new","label":"New"}]}}]'`
      }
    ],
    auth: true,
    run: async (c) => {
      const key = need(c, "key");
      bare(key, "table key", "key", "invalid_table");
      const answer = await c.call(
        "POST",
        `${db(c)}/tables`,
        clean({ key, label: str(c, "label"), fields: initialFields(c) })
      );
      show(c, answer, () => `Created table ${answer.table.key}
${tableLines(answer.table)}`);
    }
  },
  {
    path: ["databases", "tables", "update"],
    summary: "Change a table's label (Owner). --updated-at (from `tables get`) refuses overwriting a newer change",
    example: 'agenticid databases tables update dbs_abc123 orders --label "Customer orders" --updated-at 1765540800000',
    positionals: [DB_ARG, TABLE_ARG],
    flags: [
      { name: "label", type: "string", description: "The new label" },
      {
        name: "updated-at",
        type: "number",
        description: "Required: the table's updated-at you read with `tables get`; a different current value is refused (409 version_conflict)"
      }
    ],
    auth: true,
    run: async (c) => {
      const label = need(c, "label");
      const updatedAt = needNumber(
        c,
        "updated-at",
        "read the table's updated-at with `databases tables get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one"
      );
      const answer = await c.call("PATCH", tablePath(c), { label, updatedAt });
      show(c, answer, () => tableLines(answer.table));
    }
  },
  {
    path: ["databases", "tables", "archive"],
    summary: "Archive a table (Owner); its rows are kept",
    example: "agenticid databases tables archive dbs_abc123 orders",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${tablePath(c)}/archive`);
      show(c, answer, () => `Archived table ${answer.table.key}
`);
    }
  },
  // ---- fields ----
  {
    path: ["databases", "fields", "list"],
    summary: "List a table's fields",
    example: "agenticid databases fields list dbs_abc123 orders",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [{ name: "archived", type: "boolean", description: "Include archived fields" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `${tablePath(c)}/fields${query({ archived: bool(c, "archived") ? "true" : void 0 })}`
      );
      show(c, answer, () => lines2(answer.fields.map(fieldRow), FIELD_HEAD, "No fields"));
    }
  },
  {
    path: ["databases", "fields", "get"],
    summary: "Show one field by its full key",
    example: "agenticid databases fields get dbs_abc123 orders contact_email__email",
    positionals: [DB_ARG, TABLE_ARG, FIELD_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", fieldPath(c));
      show(c, answer, () => fieldLines(answer.field));
    }
  },
  {
    path: ["databases", "fields", "add"],
    summary: "Add a field from a bare name and a type (Owner); its full key is <name>__<type suffix>",
    example: "agenticid databases fields add dbs_abc123 orders --name contact_email --type email --required",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [
      {
        name: "name",
        type: "string",
        description: "The bare name: lower case letters, digits and single underscores. Never the type suffix; `__` is refused"
      },
      { name: "type", type: "string", description: `The type: ${FIELD_TYPES.join(", ")}` },
      {
        name: "label",
        type: "string",
        description: "What the console shows (default: made from the name)"
      },
      {
        name: "required",
        type: "boolean",
        description: "Every row needs a value (existing rows need a default)"
      },
      {
        name: "default",
        type: "string",
        description: "The value new rows take when none is given"
      },
      ...SETTINGS_FLAGS
    ],
    auth: true,
    run: async (c) => {
      const name = need(c, "name");
      const type = need(c, "type");
      bare(name, "name", "name", "invalid_field");
      const body = clean({
        name,
        type,
        label: str(c, "label"),
        required: maybe(c, "required"),
        default: str(c, "default") === void 0 ? void 0 : defaultFor(type, str(c, "default")),
        settings: settingsOf(c)
      });
      const answer = await c.call("POST", `${tablePath(c)}/fields`, body);
      show(c, answer, () => `Added ${answer.field.key}
${fieldLines(answer.field)}`);
    }
  },
  {
    path: ["databases", "fields", "update"],
    summary: "Rename a field, change its type, label, rules or default (Owner); --preview only reports the effect on the rows",
    example: "agenticid databases fields update dbs_abc123 orders units__integer --type decimal --updated-at 1765540800000",
    positionals: [DB_ARG, TABLE_ARG, FIELD_ARG],
    flags: [
      {
        name: "name",
        type: "string",
        description: "The new bare name (never with `__`); the full key changes with it"
      },
      {
        name: "type",
        type: "string",
        description: `The new type: ${FIELD_TYPES.join(", ")}. Values are converted; the ones that cannot be are reported first`
      },
      { name: "label", type: "string", description: "The new label" },
      {
        name: "required",
        type: "boolean",
        description: "Every row needs a value (--optional to allow empty)"
      },
      { name: "optional", type: "boolean", description: "Rows may leave the field empty" },
      { name: "default", type: "string", description: "The new default value (`null` removes it)" },
      ...SETTINGS_FLAGS,
      {
        name: "clear-invalid",
        type: "boolean",
        description: "Empty the values that cannot be converted instead of refusing the change"
      },
      {
        name: "preview",
        type: "boolean",
        description: "Only report what would change (rows, invalid values, samples); change nothing. Needs no --updated-at"
      },
      {
        name: "updated-at",
        type: "number",
        description: "The field's updated-at you read with `fields get`. Required unless --preview; a different current value is refused (409 version_conflict)"
      }
    ],
    auth: true,
    run: async (c) => {
      bare(str(c, "name"), "name", "name", "invalid_field");
      if (bool(c, "required") && bool(c, "optional")) {
        throw usage3("Give --required or --optional, not both");
      }
      const preview = given(c, "preview") ? maybe(c, "preview") : void 0;
      const updatedAt = preview ? num(c, "updated-at") : needNumber(
        c,
        "updated-at",
        "read the field's updated-at with `databases fields get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one. Only --preview can go without it"
      );
      let def;
      if (str(c, "default") !== void 0) {
        const type = str(c, "type") ?? (await c.call("GET", fieldPath(c))).field.type;
        def = defaultFor(type, str(c, "default"));
      }
      const body = clean({
        name: str(c, "name"),
        type: str(c, "type"),
        label: str(c, "label"),
        required: bool(c, "optional") ? false : maybe(c, "required"),
        default: def,
        settings: settingsOf(c),
        clearInvalid: given(c, "clear-invalid") ? maybe(c, "clear-invalid") : void 0,
        preview,
        updatedAt
      });
      const answer = await c.call("PATCH", fieldPath(c), body);
      const { impact } = answer;
      show(
        c,
        answer,
        () => `${answer.applied ? "Changed" : "Preview, nothing changed"}: ${answer.field.key}
Impact   ${impact.rows} rows, ${impact.invalid} cannot be converted, ${impact.rewrites} rewritten
${impact.samples.map((s) => `  ${s.id}  ${JSON.stringify(s.value)}  ${s.message}
`).join("")}${fieldLines(answer.field)}`
      );
    }
  },
  {
    path: ["databases", "fields", "archive"],
    summary: "Archive a field (Owner); its values are kept",
    example: "agenticid databases fields archive dbs_abc123 orders contact_email__email",
    positionals: [DB_ARG, TABLE_ARG, FIELD_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${fieldPath(c)}/archive`);
      show(c, answer, () => `Archived ${answer.field.key}
`);
    }
  },
  // ---- rows ----
  {
    path: ["databases", "rows", "list"],
    summary: "List a table's rows, with search, filters, sorting and paging",
    example: "agenticid databases rows list dbs_abc123 orders --filter units__integer:gte:10 --sort -created_at --limit 20",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [
      ...PAGE2.map(
        (f) => f.name === "limit" ? { ...f, description: "How many per page (default 50, at most 200)" } : f
      ),
      {
        name: "search",
        short: "q",
        type: "string",
        description: "Keep rows whose text fields contain this (up to 100 characters)"
      },
      {
        name: "sort",
        type: "string",
        description: "A full field key, created_at or updated_at; a leading `-` sorts descending"
      },
      { name: "filter", type: "repeat", description: FILTER_HELP },
      { name: "fields", type: "list", description: "Only these full keys (comma-separated)" },
      { name: "archived", type: "boolean", description: "List archived rows instead" },
      { name: "all", type: "boolean", description: "Follow the cursors and return every page" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await rowsAnswer(c);
      show(
        c,
        answer,
        () => rowsTable(answer.rows) + (answer.total !== null && answer.total !== void 0 ? `${answer.total} matching
` : "") + more2(answer)
      );
    }
  },
  {
    path: ["databases", "rows", "get"],
    summary: "Show one row with its version",
    example: "agenticid databases rows get dbs_abc123 orders rec_abc123",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", rowPath(c));
      show(c, answer, () => rowLines(answer.row));
    }
  },
  {
    path: ["databases", "rows", "add"],
    summary: "Add a row (Editor); values are keyed by full field keys, missing ones take their default",
    example: "agenticid databases rows add dbs_abc123 orders --set customer__text=Acme --set units__integer=12",
    positionals: [DB_ARG, TABLE_ARG],
    flags: DATA_FLAGS,
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${tablePath(c)}/rows`, { data: rowData(c) });
      show(c, answer, () => `Added ${answer.row.id}
${rowLines(answer.row)}`);
    }
  },
  {
    path: ["databases", "rows", "update"],
    summary: "Change a row (Editor); only the values you give change. --version (from `rows get`) refuses overwriting a newer change",
    example: "agenticid databases rows update dbs_abc123 orders rec_abc123 --set units__integer=14 --version 1",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [
      ...DATA_FLAGS,
      {
        name: "version",
        type: "number",
        description: "Required: the version you read with `rows get`; a different current version is refused (409 version_conflict)"
      }
    ],
    auth: true,
    run: async (c) => {
      const version = needNumber(
        c,
        "version",
        "read the row's version with `databases rows get` (shown as `version`) and pass it back, so this update never replaces a newer edit"
      );
      const answer = await c.call("PATCH", rowPath(c), { data: rowData(c), version });
      show(c, answer, () => `Updated ${answer.row.id}
${rowLines(answer.row)}`);
    }
  },
  {
    path: ["databases", "rows", "archive"],
    summary: "Archive a row (Editor); it leaves the default list and keeps its timeline",
    example: "agenticid databases rows archive dbs_abc123 orders rec_abc123",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${rowPath(c)}/archive`);
      show(c, answer, () => `Archived ${answer.row.id}
`);
    }
  },
  // ---- timeline and comments ----
  {
    path: ["databases", "timeline"],
    summary: "Show a row's timeline: its comments and its changes, oldest first, with the counts",
    example: "agenticid databases timeline dbs_abc123 orders rec_abc123 --filter comments",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [
      { name: "filter", type: "string", description: "all, comments or activity (default: all)" },
      ...PAGE2
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `${rowPath(c)}/timeline${query({ filter: str(c, "filter"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => `All ${answer.counts.all}, comments ${answer.counts.comments}, activity ${answer.counts.activity}
${lines2(answer.entries.map(entryRow), ["ID", "WHEN", "KIND", "BY", "WHAT"], "Nothing yet")}${more2(answer)}`
      );
    }
  },
  {
    path: ["databases", "comments", "add"],
    summary: "Comment on a row (Commenter)",
    example: 'agenticid databases comments add dbs_abc123 orders rec_abc123 --body "Shipped on Monday"',
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [{ name: "body", type: "string", description: "The comment (1 to 1000 characters)" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${rowPath(c)}/comments`, {
        body: need(c, "body")
      });
      show(c, answer, () => `Commented (${answer.comment.id})
`);
    }
  },
  {
    path: ["databases", "comments", "get"],
    summary: "Show one comment",
    example: "agenticid databases comments get dbs_abc123 cm_abc123",
    positionals: [
      DB_ARG,
      {
        name: "comment",
        description: "Comment id (cm_\u2026, see `databases timeline`)",
        required: true
      }
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/comments/${enc(c, 1)}`);
      const m = answer.comment;
      show(
        c,
        answer,
        () => `${m.id}  on ${m.tableKey}/${m.rowId}
By       ${m.author}
Written  ${iso(m.createdAt)}${m.editedAt ? `, edited ${iso(m.editedAt)}` : ""}

${m.body}
`
      );
    }
  },
  {
    path: ["databases", "comments", "edit"],
    summary: "Change your own comment",
    example: 'agenticid databases comments edit dbs_abc123 cm_abc123 --body "Shipped on Tuesday"',
    positionals: [DB_ARG, { name: "comment", description: "Comment id (cm_\u2026)", required: true }],
    flags: [{ name: "body", type: "string", description: "The new text (1 to 1000 characters)" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `${db(c)}/comments/${enc(c, 1)}`, {
        body: need(c, "body")
      });
      show(c, answer, () => `Edited ${answer.comment.id}
`);
    }
  },
  {
    path: ["databases", "comments", "remove"],
    summary: "Remove a comment: its author, or an Owner. The text disappears; the timeline notes who removed it",
    example: "agenticid databases comments remove dbs_abc123 cm_abc123",
    positionals: [DB_ARG, { name: "comment", description: "Comment id (cm_\u2026)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `${db(c)}/comments/${enc(c, 1)}`);
      show(c, answer, () => `Removed ${answer.id}
`);
    }
  },
  // ---- sharing ----
  {
    path: ["databases", "grants", "list"],
    summary: "List who can open a database and with which role (Owner)",
    example: "agenticid databases grants list dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/grants`);
      show(c, answer, () => lines2(answer.grants.map(grantRow), GRANT_HEAD, "No grants"));
    }
  },
  {
    path: ["databases", "grants", "grant"],
    summary: `Give an agent, an agent team, a person or the whole workspace a role (${ROLES}) on a database (Owner)`,
    example: [
      "agenticid databases grants grant dbs_abc123 --agent ada --role editor",
      "agenticid databases grants grant dbs_abc123 --team Finance --role viewer",
      "# All Agents: every active agent",
      'agenticid databases grants grant dbs_abc123 --team "All Agents" --role viewer',
      "# A person: they use the console, whatever agent they act as (they must be workspace members who have signed in)",
      "agenticid databases grants grant dbs_abc123 --user ada@example.com --role commenter",
      "# The whole workspace: every agent and every member",
      "agenticid databases grants grant dbs_abc123 --workspace --role viewer"
    ].join("\n"),
    positionals: [DB_ARG],
    flags: [
      { name: "agent", type: "string", description: "The agent: id (ag_\u2026) or slug" },
      {
        name: "team",
        type: "string",
        description: "The agent team: id (tm_\u2026) or exact name (All Agents grants every active agent)"
      },
      {
        name: "user",
        type: "string",
        description: "A person of the workspace: id (us_\u2026, see `databases candidates`) or email; they must be a workspace member who has signed in"
      },
      {
        name: "workspace",
        type: "boolean",
        description: "The whole workspace: every agent and every member"
      },
      { name: "role", type: "string", description: `viewer, commenter, editor or owner` }
    ],
    auth: true,
    run: async (c) => {
      const agent2 = str(c, "agent");
      const team2 = str(c, "team");
      const user = str(c, "user");
      const whole = bool(c, "workspace");
      if ([agent2 !== void 0, team2 !== void 0, user !== void 0, whole].filter(Boolean).length !== 1) {
        throw usage3("Give --agent, --team, --user or --workspace (one of them)");
      }
      const role2 = need(c, "role");
      const body = agent2 === void 0 ? team2 === void 0 ? user !== void 0 ? { subjectType: "user", subjectId: await personId(c, user), role: role2 } : {
        subjectType: "workspace",
        subjectId: (await c.call("GET", `${db(c)}/candidates`)).workspace.id,
        role: role2
      } : { subjectType: "team", subjectId: await teamId(c, team2), role: role2 } : { subjectType: "agent", subjectId: await agentId(c, agent2), role: role2 };
      const answer = await c.call("POST", `${db(c)}/grants`, body);
      show(
        c,
        answer,
        () => `${answer.grant.subject.name} is ${answer.grant.role} (${answer.grant.id})
`
      );
    }
  },
  {
    path: ["databases", "grants", "update"],
    summary: "Change the role of a grant (Owner); the last Owner cannot be demoted",
    example: "agenticid databases grants update dbs_abc123 dg_abc123 --role viewer",
    positionals: [
      DB_ARG,
      {
        name: "grant",
        description: "Grant id (dg_\u2026, see `databases grants list`)",
        required: true
      }
    ],
    flags: [{ name: "role", type: "string", description: "viewer, commenter, editor or owner" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `${db(c)}/grants/${enc(c, 1)}`, {
        role: need(c, "role")
      });
      show(c, answer, () => `${answer.grant.subject.name} is now ${answer.grant.role}
`);
    }
  },
  {
    path: ["databases", "grants", "revoke"],
    summary: "Take a grant away (Owner); the last Owner cannot be removed",
    example: "agenticid databases grants revoke dbs_abc123 dg_abc123",
    positionals: [DB_ARG, { name: "grant", description: "Grant id (dg_\u2026)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `${db(c)}/grants/${enc(c, 1)}`);
      show(c, answer, () => `Revoked ${answer.id}
`);
    }
  },
  {
    path: ["databases", "candidates"],
    summary: "List the agents, agent teams, people and the workspace you can give a role on this database (Owner)",
    example: "agenticid databases candidates dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/candidates`);
      show(
        c,
        answer,
        () => lines2(
          [
            ...answer.agents.map((a) => [a.id, "agent", a.name, a.slug]),
            ...answer.teams.map((t) => [t.id, "team", t.name, t.label]),
            ...(answer.people ?? []).map((p) => [p.id, "person", p.name, p.email]),
            ...answer.workspace ? [
              [
                answer.workspace.id,
                "workspace",
                answer.workspace.name,
                "every agent and every member"
              ]
            ] : []
          ],
          ["ID", "TYPE", "NAME", "DETAIL"],
          "Nobody left to add"
        )
      );
    }
  }
];

// cli/src/read-user-file.ts
async function readUserFile(io2, path) {
  try {
    return await io2.readFile(path);
  } catch {
    throw new CliError("usage", `Cannot read ${path}`, EXIT.usage);
  }
}

// cli/src/drive-commands.ts
var PAGE3 = [
  { name: "limit", type: "number", description: "How many (1 to 500)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" }
];
var DRIVE_ARG = {
  name: "drive",
  description: "Drive id (drv_\u2026) or its exact name; `My Drive` is yours",
  required: true
};
var NODE_ARG = {
  name: "node",
  description: "File or folder id (nd_\u2026, see `drive ls`)",
  required: true
};
async function driveId(c, ref) {
  if (ref.startsWith("drv_")) return ref;
  const { drives } = await c.call("GET", "/v1/drives");
  const found = drives.filter((d) => d.name.toLowerCase() === ref.toLowerCase());
  if (found.length !== 1) {
    throw new CliError(
      "not_found",
      `No single drive named "${ref}" (use its id, which starts with drv_)`,
      EXIT.refused
    );
  }
  return found[0].id;
}
var drive = async (c, i = 0) => encodeURIComponent(await driveId(c, pos(c, i)));
var size = (n) => n === null ? "" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KiB` : `${(n / 1048576).toFixed(1)} MiB`;
var iso2 = (ms) => new Date(ms).toISOString().replace("T", " ").replace(/:\d\d\.\d+Z$/, "Z");
var driveRow = (d) => [
  d.id,
  d.name,
  d.kind === "private" ? "private" : "shared",
  d.role,
  d.owner.name,
  d.storage
];
var DRIVE_HEAD = ["ID", "NAME", "KIND", "YOUR ROLE", "OWNER", "STORAGE"];
var nodeRow = (n) => [n.id, n.kind, n.name, size(n.size), iso2(n.updatedAt)];
var NODE_HEAD = ["ID", "KIND", "NAME", "SIZE", "UPDATED"];
var grantRow2 = (g) => [
  g.id,
  g.subject.type,
  g.subject.name + (g.subject.archived ? " (archived)" : ""),
  g.role
];
var GRANT_HEAD2 = ["ID", "TYPE", "SUBJECT", "ROLE"];
var one = (d) => `${d.name}
Id       ${d.id}
Kind     ${d.kind}
Your role ${d.role}
Owner    ${d.owner.name}
Storage  ${d.storage}
`;
var driveCommands = [
  {
    path: ["drive", "list"],
    summary: "List your drives: My Drive first, then the Shared Drives you own or were given",
    example: "agenticid drive list",
    positionals: [],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", "/v1/drives");
      show(c, answer, () => table(answer.drives.map(driveRow), DRIVE_HEAD));
    }
  },
  {
    path: ["drive", "create"],
    summary: "Create a Shared Drive you own",
    example: 'agenticid drive create --name "Research"',
    positionals: [],
    flags: [{ name: "name", type: "string", description: "The drive's name" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", "/v1/drives", { name: need(c, "name") });
      show(
        c,
        answer,
        () => `Created ${answer.drive.name} (${answer.drive.id}), storage ${answer.drive.storage}
`
      );
    }
  },
  {
    path: ["drive", "get"],
    summary: "Show one drive you can see, with your role on it",
    example: 'agenticid drive get "My Drive"',
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/drives/${await drive(c)}`);
      show(c, answer, () => one(answer.drive));
    }
  },
  {
    path: ["drive", "rename"],
    summary: "Rename a Shared Drive (owner)",
    example: 'agenticid drive rename Research --name "Market research"',
    positionals: [DRIVE_ARG],
    flags: [{ name: "name", type: "string", description: "The new name" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `/v1/drives/${await drive(c)}`, {
        name: need(c, "name")
      });
      show(c, answer, () => `Renamed to ${answer.drive.name}
`);
    }
  },
  {
    path: ["drive", "provision"],
    summary: "Retry creating a drive's storage bucket (owner or editor); safe to repeat",
    example: "agenticid drive provision Research",
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/drives/${await drive(c)}/provision`);
      show(c, answer, () => `${answer.drive.name}: storage ${answer.drive.storage}
`);
    }
  },
  {
    path: ["drive", "ls"],
    summary: "List the folders and files of a folder, or of the drive's root",
    example: "agenticid drive ls Research --parent nd_abc123 --q report",
    positionals: [DRIVE_ARG],
    flags: [
      { name: "parent", type: "string", description: "A folder id; leave it out for the root" },
      {
        name: "q",
        type: "string",
        description: "Keep the names that contain this text, in this folder only"
      },
      ...PAGE3
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/drives/${await drive(c)}/nodes${query({ parent: str(c, "parent"), q: str(c, "q"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      const where = `/${answer.path.map((n) => n.name).join("/")}`;
      show(
        c,
        answer,
        () => `${where}
${answer.items.length > 0 ? table(answer.items.map(nodeRow), NODE_HEAD) : "Empty\n"}${answer.next ? `More: --cursor ${answer.next}
` : ""}`
      );
    }
  },
  {
    path: ["drive", "mkdir"],
    summary: "Create a folder (owner or editor)",
    example: 'agenticid drive mkdir Research --name "Reports" --parent nd_abc123',
    positionals: [DRIVE_ARG],
    flags: [
      { name: "name", type: "string", description: "The folder's name" },
      { name: "parent", type: "string", description: "A folder id; leave it out for the root" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/drives/${await drive(c)}/folders`, {
        name: need(c, "name"),
        ...str(c, "parent") ? { parentId: str(c, "parent") } : {}
      });
      show(c, answer, () => `Created folder ${answer.node.name} (${answer.node.id})
`);
    }
  },
  {
    path: ["drive", "upload"],
    summary: "Upload a file from this computer (owner or editor; up to the API's size limit)",
    example: "agenticid drive upload Research ./report.pdf --parent nd_abc123 --name Q4.pdf",
    positionals: [DRIVE_ARG, { name: "path", description: "The file to upload", required: true }],
    flags: [
      {
        name: "name",
        type: "string",
        description: "The name in the drive (default: the file's own name)"
      },
      { name: "parent", type: "string", description: "A folder id; leave it out for the root" }
    ],
    auth: true,
    run: async (c) => {
      const path = pos(c, 1);
      const bytes2 = await readUserFile(c.io, path);
      const name = str(c, "name") ?? path.split("/").pop();
      const answer = await c.call(
        "POST",
        `/v1/drives/${await drive(c)}/files${query({ name, parent: str(c, "parent") })}`,
        void 0,
        void 0,
        false,
        { bytes: bytes2 }
      );
      show(
        c,
        answer,
        () => `Uploaded ${answer.node.name} (${answer.node.id}, ${size(answer.node.size)})
`
      );
    }
  },
  {
    path: ["drive", "info"],
    summary: "Show one file's or folder's details",
    example: "agenticid drive info Research nd_abc123",
    positionals: [DRIVE_ARG, NODE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/drives/${await drive(c)}/files/${enc(c, 1)}`
      );
      const n = answer.node;
      show(
        c,
        answer,
        () => `${n.name}
Id       ${n.id}
Kind     ${n.kind}
Type     ${n.contentType ?? ""}
Size     ${size(n.size)}
Updated  ${iso2(n.updatedAt)}
`
      );
    }
  },
  {
    path: ["drive", "download"],
    summary: "Download a file's bytes",
    example: "agenticid drive download Research nd_abc123 --out report.pdf",
    positionals: [DRIVE_ARG, NODE_ARG],
    flags: [
      {
        name: "out",
        type: "string",
        description: "Save to this path (otherwise the bytes go to standard output)"
      },
      {
        name: "range",
        type: "string",
        description: "Only these bytes, as an HTTP range, such as bytes=0-1023"
      },
      {
        name: "attachment",
        type: "boolean",
        description: "Ask for the download form instead of the inline preview"
      }
    ],
    auth: true,
    run: async (c) => {
      const path = `/v1/drives/${await drive(c)}/files/${enc(c, 1)}/content${query({ download: bool(c, "attachment") ? "1" : void 0 })}`;
      const range = str(c, "range");
      const bytes2 = await c.call(
        "GET",
        path,
        void 0,
        void 0,
        true,
        range ? { headers: { range } } : void 0
      );
      const out = str(c, "out");
      if (!out) return void c.io.bytes(bytes2);
      await c.io.writeFile(out, bytes2);
      show(
        c,
        { path: out, sizeBytes: bytes2.length },
        () => `Saved ${out} (${bytes2.length} bytes)
`
      );
    }
  },
  {
    path: ["drive", "grants", "list"],
    summary: "Show who has access to a Shared Drive (owner)",
    example: "agenticid drive grants list Research",
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/drives/${await drive(c)}/grants`);
      show(
        c,
        answer,
        () => `Owner  ${answer.owner.name}
${answer.grants.length > 0 ? table(answer.grants.map(grantRow2), GRANT_HEAD2) : "No grants\n"}`
      );
    }
  },
  {
    path: ["drive", "grants", "set"],
    summary: "Give an agent or an agent team access, or change its role (owner)",
    example: "agenticid drive grants set Research --agent ada --role editor",
    positionals: [DRIVE_ARG],
    flags: [
      { name: "agent", type: "string", description: "The agent: an id, slug or address" },
      { name: "team", type: "string", description: "The agent team: an id or its exact name" },
      { name: "role", type: "string", description: "viewer or editor" }
    ],
    auth: true,
    run: async (c) => {
      const agent2 = str(c, "agent");
      const team2 = str(c, "team");
      if (!agent2 === !team2) {
        throw new CliError("usage", "Give exactly one of --agent or --team", EXIT.usage);
      }
      const role2 = need(c, "role");
      if (!["viewer", "editor"].includes(role2)) {
        throw new CliError("usage", "--role is viewer or editor", EXIT.usage);
      }
      const body = agent2 ? { subjectType: "agent", subjectId: await agentId(c, agent2), role: role2 } : { subjectType: "team", subjectId: await teamId(c, team2), role: role2 };
      const answer = await c.call("PUT", `/v1/drives/${await drive(c)}/grants`, body);
      show(
        c,
        answer,
        () => `${answer.grant.subject.name} is now ${answer.grant.role} (${answer.grant.id})
`
      );
    }
  },
  {
    path: ["drive", "grants", "remove"],
    summary: "Remove one grant (owner); the subject's other grants, such as through a team, stay",
    example: "agenticid drive grants remove Research gr_abc123",
    positionals: [
      DRIVE_ARG,
      { name: "grant", description: "Grant id (see `drive grants list`)", required: true }
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "DELETE",
        `/v1/drives/${await drive(c)}/grants/${enc(c, 1)}`
      );
      show(c, answer, () => "Removed\n");
    }
  },
  {
    path: ["drive", "candidates"],
    summary: "List the agents and teams the owner can share the drive with or hand it to",
    example: "agenticid drive candidates Research",
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/drives/${await drive(c)}/candidates`);
      show(c, answer, () => {
        const rows = [
          ...answer.teams.map((t) => ["team", t.id, t.label]),
          ...answer.agents.map((a) => ["agent", a.id, `${a.name} (${a.slug})`])
        ];
        return rows.length > 0 ? table(rows, ["TYPE", "ID", "NAME"]) : "Nobody to share with\n";
      });
    }
  },
  {
    path: ["drive", "transfer"],
    summary: "Transfer a Shared Drive to another agent (owner); you keep Editor access",
    example: "agenticid drive transfer Research ada --yes",
    positionals: [
      DRIVE_ARG,
      { name: "agent", description: "The new owner: an id, slug or address", required: true }
    ],
    flags: [YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Transferring a drive's ownership");
      const answer = await c.call("POST", `/v1/drives/${await drive(c)}/transfer`, {
        agentId: await agentId(c, pos(c, 1))
      });
      show(
        c,
        answer,
        () => `Transferred ${clip(answer.drive.name, 60)}; your role is now ${answer.drive.role}
`
      );
    }
  }
];

// cli/src/item-commands.ts
var REF_ARG = {
  name: "ref",
  description: "An item reference (task/tk_\u2026, row/<database>/<table>/<row>, file/\u2026) or its permanent link",
  required: true
};
var lines3 = (rows, head, empty) => rows.length > 0 ? table(rows, head) : `${empty}
`;
var PAGE4 = [
  { name: "limit", type: "number", description: "Comments per page (default 50, at most 100)" },
  { name: "cursor", type: "string", description: "`next` from the previous page" }
];
var refOf = (c) => {
  const ref = pos(c, 0);
  if (!ref) throw new CliError("usage", "Give the item's reference or permanent link", EXIT.usage);
  return ref;
};
var REF_FLAG = {
  name: "ref",
  type: "string",
  description: "Only for a row comment kept in the database's own timeline (cm_\u2026): the row's reference"
};
var itemCommands = [
  {
    path: ["items", "resolve"],
    summary: "Open an item from its reference or permanent link: title, parent, breadcrumbs and whether you may comment",
    example: "agenticid items resolve https://app.agenticid.cloud/items/task/tk_abc123",
    positionals: [REF_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/items/resolve${query({ ref: refOf(c) })}`);
      const i = answer.item;
      show(
        c,
        answer,
        () => `${i.typeLabel}  ${i.title}
Ref      ${i.ref}
Link     ${i.url}
Parent   ${i.parent.label} (${i.parent.ref ?? i.parent.path})
Path     ${i.breadcrumbs.map((b) => b.label).join(" > ")}
Comment  ${i.access.comment ? "you may comment" : "read only"}
`
      );
    }
  },
  {
    path: ["items", "comments", "list"],
    summary: "List the comments and replies on an item, oldest first",
    example: "agenticid items comments list task/tk_abc123 --limit 20",
    positionals: [REF_ARG],
    flags: PAGE4,
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/items/comments${query({ ref: refOf(c), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => `${answer.item.title}  ${answer.item.url}
${lines3(
          answer.comments.map((m) => [
            m.id,
            m.parentId ? `  re ${m.parentId}` : "",
            when(m.createdAt),
            m.author.name,
            m.removed ? "(removed)" : `${clip(m.body, 70)}${m.editedAt ? " (edited)" : ""}`
          ]),
          ["ID", "REPLY TO", "WHEN", "BY", "COMMENT"],
          "No comments"
        )}${answer.next ? `More: --cursor ${answer.next}
` : ""}`
      );
    }
  },
  {
    path: ["items", "comments", "add"],
    summary: "Comment on an item, or reply to a comment of the same item",
    example: 'agenticid items comments add task/tk_abc123 --body "Done, see the file" --reply-to ic_abc123',
    positionals: [REF_ARG],
    flags: [
      { name: "body", type: "string", description: "The comment text" },
      { name: "reply-to", type: "string", description: "The id of the comment to reply to" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", "/v1/items/comments", {
        ref: refOf(c),
        body: need(c, "body"),
        ...str(c, "reply-to") ? { parentId: str(c, "reply-to") } : {}
      });
      show(c, answer, () => `Added ${answer.comment.id}
`);
    }
  },
  {
    path: ["items", "comments", "edit"],
    summary: "Edit your comment",
    example: 'agenticid items comments edit ic_abc123 --body "Done, see plan.txt"',
    positionals: [{ name: "comment", description: "The comment id (ic_\u2026)", required: true }],
    flags: [{ name: "body", type: "string", description: "The new text" }, REF_FLAG],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `/v1/items/comments/${enc(c, 0)}`, {
        body: need(c, "body"),
        ...str(c, "ref") ? { ref: str(c, "ref") } : {}
      });
      show(c, answer, () => `Edited ${answer.comment.id}
`);
    }
  },
  {
    path: ["items", "comments", "remove"],
    summary: "Remove your comment (replies stay in place)",
    example: "agenticid items comments remove ic_abc123 --yes",
    positionals: [{ name: "comment", description: "The comment id (ic_\u2026)", required: true }],
    flags: [REF_FLAG, YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Removing a comment");
      const answer = await c.call(
        "DELETE",
        `/v1/items/comments/${enc(c, 0)}${query({ ref: str(c, "ref") })}`
      );
      show(c, answer, () => `Removed ${answer.id}
`);
    }
  }
];

// cli/src/planning-commands.ts
var AGENT = {
  name: "agent",
  type: "string",
  description: "Whose calendar or tasks: agent id or slug (default: you). Changing someone else's needs a manager key"
};
var PAGE5 = [
  { name: "limit", type: "number", description: "How many (default 100)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" }
];
var more3 = (answer) => answer.next ? `More: --cursor ${answer.next}
` : "";
var lines4 = (rows, head, empty) => rows.length > 0 ? table(rows, head) : `${empty}
`;
var agent = (c) => str(c, "agent");
var maybe2 = (c, name) => {
  const v = c.parsed.flags[name];
  return typeof v === "boolean" ? v : void 0;
};
var clean2 = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== void 0));
var GUEST_LINK = {
  name: "link",
  description: "The answer link from the invitation email (https://app.agenticid.cloud/rsvp/<token>), or just its token",
  required: true
};
var guestToken = (c) => {
  const given2 = c.parsed.positionals[0] ?? "";
  const token = /\/rsvp\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/.exec(given2)?.[1] ?? (/^[A-Za-z0-9_-]+$/.test(given2) ? given2 : "");
  if (!token) {
    throw new CliError(
      "usage",
      "Give the answer link from the invitation email, or its token",
      EXIT.usage
    );
  }
  return token;
};
var guestLines = (e) => `${e.title}
Organizer ${e.organizer}
When      ${e.when}
${e.location ? `Where     ${e.location}
` : ""}You       ${e.guest} (${e.response})
${e.notes ? `
${e.notes}
` : ""}`;
var EVENT_ARG = { name: "event", description: "Event id (ce_\u2026)", required: true };
var TASK_ARG = { name: "task", description: "Task id (tk_\u2026)", required: true };
var LIST_ARG = { name: "list", description: "List id (tl_\u2026)", required: true };
var EVENT_FLAGS = [
  { name: "title", type: "string", description: "Event title" },
  {
    name: "start",
    type: "string",
    description: "Start: 2026-12-14T09:00:00+04:00 (a time without an offset is Dubai time), or a day for an all-day event"
  },
  {
    name: "end",
    type: "string",
    description: "End: after the start (timed), or the last day (all-day). Default: one hour after start / the start day"
  },
  {
    name: "all-day",
    type: "boolean",
    description: "A whole-day event (--no-all-day for a timed one)"
  },
  { name: "repeat", type: "string", description: "none, daily, weekly or monthly" },
  {
    name: "guest",
    type: "list",
    description: "Guest email address (repeat the flag or comma-separate). Agents of the workspace get an invitation"
  },
  { name: "location", type: "string", description: "A place or a meeting link" },
  { name: "notes", type: "string", description: "Notes" }
];
var eventRow = (e) => [
  e.id,
  e.allDay ? `${e.start} (all day)` : when(e.start),
  e.title,
  e.repeat === "none" ? "" : e.repeat,
  e.role === "guest" ? `guest: ${e.response}` : "organizer"
];
var eventLines = (e) => `${e.title}
Id        ${e.id}
Start     ${e.start}
End       ${e.end}${e.allDay ? " (all day, last day)" : ""}
Repeat    ${e.repeat}
Organizer ${e.organizer ? `${e.organizer.name} (${e.organizer.slug})` : "?"}
You are   ${e.role}${e.response ? ` (${e.response})` : ""}
${e.location ? `Where     ${e.location}
` : ""}${e.guests.length > 0 ? `Guests    ${e.guests.map((g) => `${g.email} [${g.response}]`).join(", ")}
` : ""}${e.notes ? `
${e.notes}
` : ""}`;
var eventPage = (answer) => lines4(answer.events.map(eventRow), ["ID", "WHEN", "TITLE", "REPEAT", "YOU"], "No events") + more3(answer);
var taskRow = (t) => [
  t.id,
  t.done ? "[x]" : "[ ]",
  clip(t.title, 50),
  t.dueDate ?? "",
  t.priority,
  t.status,
  t.assignee?.slug ?? "unassigned",
  t.list.name
];
var TASK_HEAD = ["ID", "", "TASK", "DUE", "PRIORITY", "STATUS", "ASSIGNEE", "LIST"];
var nothing = (value) => value === void 0 ? void 0 : /^(none|unassigned|)$/i.test(value) ? null : value;
var TASK_FLAGS = [
  { name: "title", type: "string", description: "Task title" },
  { name: "notes", type: "string", description: "Notes" },
  {
    name: "assignee",
    type: "string",
    description: "Agent id or slug; `none` for Unassigned. Shared list: an active member of its team. Personal list: its owner"
  },
  { name: "due", type: "string", description: "Due day, YYYY-MM-DD; `none` to clear" },
  { name: "status", type: "string", description: "todo, in_progress or done" },
  { name: "priority", type: "string", description: "low, normal, high or urgent" }
];
var taskBody = (c) => clean2({
  title: str(c, "title"),
  notes: str(c, "notes"),
  assignee: nothing(str(c, "assignee")),
  dueDate: nothing(str(c, "due")),
  status: str(c, "status"),
  priority: str(c, "priority")
});
var listRow = (l) => [
  l.id,
  l.name,
  l.access === "shared" ? `shared: ${l.team?.name ?? ""}` : "personal",
  String(l.openCount),
  String(l.taskCount)
];
var planningCommands = [
  // ---- calendar ----
  {
    path: ["calendar", "events", "list"],
    summary: "List events on a calendar in a range (organized and invited to)",
    example: "agenticid calendar events list --from 2026-12-01 --to 2027-01-01",
    positionals: [],
    flags: [
      AGENT,
      {
        name: "from",
        type: "string",
        description: "Start of the range: a day or a time with an offset (default: today)"
      },
      {
        name: "to",
        type: "string",
        description: "End of the range, exclusive (default: 62 days after --from; at most 400 days)"
      },
      ...PAGE5
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/calendar/events${query({ agent: agent(c), from: str(c, "from"), to: str(c, "to"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(c, answer, () => eventPage(answer));
    }
  },
  {
    path: ["calendar", "events", "get"],
    summary: "Show one event you organize or were invited to",
    example: "agenticid calendar events get ce_abc123",
    positionals: [EVENT_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/calendar/events/${enc(c, 0)}${query({ agent: agent(c) })}`
      );
      show(c, answer, () => eventLines(answer.event));
    }
  },
  {
    path: ["calendar", "events", "create"],
    summary: "Create an event; you become the organizer",
    example: 'agenticid calendar events create --title "Standup" --start 2026-12-14T09:00:00+04:00 --end 2026-12-14T09:30:00+04:00 --repeat weekly --guest ada@your-workspace.agenticid.cloud',
    positionals: [],
    flags: [AGENT, ...EVENT_FLAGS],
    auth: true,
    run: async (c) => {
      const body = clean2({
        title: need(c, "title"),
        start: need(c, "start"),
        end: str(c, "end"),
        allDay: maybe2(c, "all-day"),
        repeat: str(c, "repeat"),
        guests: c.parsed.flags.guest === void 0 ? void 0 : list(c, "guest"),
        location: str(c, "location"),
        notes: str(c, "notes")
      });
      const answer = await c.call(
        "POST",
        `/v1/calendar/events${query({ agent: agent(c) })}`,
        body
      );
      show(c, answer, () => `Created ${answer.event.title} (${answer.event.id})
`);
    }
  },
  {
    path: ["calendar", "events", "update"],
    summary: "Change an event (organizer only); moving it asks every guest to answer again",
    example: "agenticid calendar events update ce_abc123 --start 2026-12-15T10:00:00+04:00",
    positionals: [EVENT_ARG],
    flags: [
      AGENT,
      ...EVENT_FLAGS,
      { name: "clear-guests", type: "boolean", description: "Remove every guest" }
    ],
    auth: true,
    run: async (c) => {
      const guests = bool(c, "clear-guests") ? [] : c.parsed.flags.guest === void 0 ? void 0 : list(c, "guest");
      const body = clean2({
        title: str(c, "title"),
        start: str(c, "start"),
        end: str(c, "end"),
        allDay: maybe2(c, "all-day"),
        repeat: str(c, "repeat"),
        guests,
        location: str(c, "location"),
        notes: str(c, "notes")
      });
      if (Object.keys(body).length === 0) {
        throw new CliError(
          "usage",
          "Give at least one thing to change, such as --title or --start",
          EXIT.usage
        );
      }
      const answer = await c.call(
        "PATCH",
        `/v1/calendar/events/${enc(c, 0)}${query({ agent: agent(c) })}`,
        body
      );
      show(c, answer, () => `Updated ${answer.event.title} (${answer.event.id})
`);
    }
  },
  {
    path: ["calendar", "events", "delete"],
    summary: "Delete an event (organizer only); a repeating event loses every occurrence",
    example: "agenticid calendar events delete ce_abc123",
    positionals: [EVENT_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "DELETE",
        `/v1/calendar/events/${enc(c, 0)}${query({ agent: agent(c) })}`
      );
      show(
        c,
        answer,
        () => answer.occurrencesRemoved ? "Deleted the event and all its occurrences\n" : "Deleted\n"
      );
    }
  },
  {
    path: ["calendar", "events", "respond"],
    summary: "Answer an invitation: accepted, tentative or declined",
    example: "agenticid calendar events respond ce_abc123 --response tentative",
    positionals: [EVENT_ARG],
    flags: [
      AGENT,
      { name: "response", type: "string", description: "accepted, tentative or declined" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "POST",
        `/v1/calendar/events/${enc(c, 0)}/respond${query({ agent: agent(c) })}`,
        { response: need(c, "response") }
      );
      show(c, answer, () => `You answered ${answer.event.response} to ${answer.event.title}
`);
    }
  },
  {
    path: ["calendar", "rsvp", "view"],
    summary: "Guest outside the workspace: read the invitation behind your private link (no sign-in, no key)",
    example: "agenticid calendar rsvp view https://app.agenticid.cloud/rsvp/<token>",
    positionals: [GUEST_LINK],
    flags: [],
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/calendar/rsvp/${guestToken(c)}`,
        void 0,
        void 0,
        false,
        { anonymous: true }
      );
      show(c, answer, () => guestLines(answer));
    }
  },
  {
    path: ["calendar", "rsvp", "answer"],
    summary: "Guest outside the workspace: answer accepted, tentative or declined on your private link (no sign-in, no key)",
    example: "agenticid calendar rsvp answer https://app.agenticid.cloud/rsvp/<token> --response accepted",
    positionals: [GUEST_LINK],
    flags: [{ name: "response", type: "string", description: "accepted, tentative or declined" }],
    run: async (c) => {
      const answer = await c.call(
        "POST",
        `/v1/calendar/rsvp/${guestToken(c)}`,
        { response: need(c, "response") },
        void 0,
        false,
        { anonymous: true }
      );
      show(c, answer, () => `You answered ${answer.response} to ${answer.title}
`);
    }
  },
  {
    path: ["calendar", "invitations"],
    summary: "List the events you were invited to (not the ones you organize)",
    example: "agenticid calendar invitations --response needs_response",
    positionals: [],
    flags: [
      AGENT,
      {
        name: "response",
        type: "string",
        description: "needs_response, accepted, tentative or declined"
      },
      { name: "from", type: "string", description: "Start of the range (default: today)" },
      { name: "to", type: "string", description: "End of the range, exclusive" },
      ...PAGE5
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/calendar/invitations${query({ agent: agent(c), response: str(c, "response"), from: str(c, "from"), to: str(c, "to"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(c, answer, () => eventPage(answer));
    }
  },
  {
    path: ["calendar", "deadlines"],
    summary: "List open tasks assigned to the agent with a due date (the calendar's task-deadline overlay)",
    example: "agenticid calendar deadlines --from 2026-12-01 --to 2026-12-31",
    positionals: [],
    flags: [
      AGENT,
      { name: "from", type: "string", description: "First day, YYYY-MM-DD" },
      { name: "to", type: "string", description: "Last day, YYYY-MM-DD" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/calendar/task-deadlines${query({ agent: agent(c), from: str(c, "from"), to: str(c, "to") })}`
      );
      show(
        c,
        answer,
        () => lines4(
          answer.deadlines.map((d) => [
            d.date,
            d.taskId,
            clip(d.title, 50),
            d.priority,
            d.list.name
          ]),
          ["DUE", "TASK ID", "TITLE", "PRIORITY", "LIST"],
          "No task deadlines"
        )
      );
    }
  },
  // ---- task lists ----
  {
    path: ["tasks", "lists", "list"],
    summary: "List the task lists you may open, with open counts",
    example: "agenticid tasks lists list",
    positionals: [],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/tasks/lists${query({ agent: agent(c) })}`);
      show(
        c,
        answer,
        () => lines4(answer.lists.map(listRow), ["ID", "NAME", "ACCESS", "OPEN", "TASKS"], "No lists")
      );
    }
  },
  {
    path: ["tasks", "lists", "get"],
    summary: "Show one list you may open",
    example: "agenticid tasks lists get tl_abc123",
    positionals: [LIST_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/tasks/lists/${enc(c, 0)}${query({ agent: agent(c) })}`
      );
      show(
        c,
        answer,
        () => lines4([listRow(answer.list)], ["ID", "NAME", "ACCESS", "OPEN", "TASKS"], "No lists")
      );
    }
  },
  {
    path: ["tasks", "lists", "create"],
    summary: "Create a list: personal, or shared with a team you belong to",
    example: 'agenticid tasks lists create --name "Launch" --team tm_abc123',
    positionals: [],
    flags: [
      AGENT,
      {
        name: "name",
        type: "string",
        description: "List name (unique among your personal lists, or in the team)"
      },
      {
        name: "team",
        type: "string",
        description: "Team id (tm_\u2026) to share the list with; leave out for a personal list"
      }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "POST",
        `/v1/tasks/lists${query({ agent: agent(c) })}`,
        clean2({ name: need(c, "name"), team: str(c, "team") })
      );
      show(c, answer, () => `Created ${answer.list.name} (${answer.list.id})
`);
    }
  },
  {
    path: ["tasks", "lists", "update"],
    summary: "Rename a list (its owner; a shared list: its creator, the team's owner or managers)",
    example: 'agenticid tasks lists update tl_abc123 --name "Launch plan"',
    positionals: [LIST_ARG],
    flags: [AGENT, { name: "name", type: "string", description: "New name" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "PATCH",
        `/v1/tasks/lists/${enc(c, 0)}${query({ agent: agent(c) })}`,
        { name: need(c, "name") }
      );
      show(c, answer, () => `Renamed to ${answer.list.name}
`);
    }
  },
  {
    path: ["tasks", "lists", "delete"],
    summary: "Delete a list and every task in it",
    example: "agenticid tasks lists delete tl_abc123 --yes",
    positionals: [LIST_ARG],
    flags: [AGENT, YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Deleting a list and its tasks");
      const answer = await c.call(
        "DELETE",
        `/v1/tasks/lists/${enc(c, 0)}${query({ agent: agent(c) })}`
      );
      show(
        c,
        answer,
        () => `Deleted the list and ${answer.tasksRemoved} task${answer.tasksRemoved === 1 ? "" : "s"}
`
      );
    }
  },
  {
    path: ["tasks", "teams"],
    summary: "List the teams you may share a new list with",
    example: "agenticid tasks teams",
    positionals: [],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/tasks/teams${query({ agent: agent(c) })}`);
      show(
        c,
        answer,
        () => lines4(
          answer.teams.map((t) => [t.id, t.name, t.default ? "Default" : ""]),
          ["ID", "NAME", ""],
          "No teams"
        )
      );
    }
  },
  // ---- tasks ----
  {
    path: ["tasks", "list"],
    summary: "List tasks of the lists you may open, with search and filters",
    example: "agenticid tasks list --list tl_abc123 --state open --q invoice --assignee none",
    positionals: [],
    flags: [
      AGENT,
      { name: "list", type: "string", description: "Only this list (tl_\u2026)" },
      { name: "state", type: "string", description: "open, done or all (default all)" },
      { name: "status", type: "string", description: "todo, in_progress or done" },
      { name: "q", type: "string", description: "Title or notes contain this text" },
      {
        name: "assignee",
        type: "string",
        description: "Agent id or slug, or `none` for Unassigned"
      },
      { name: "priority", type: "string", description: "low, normal, high or urgent" },
      { name: "due-from", type: "string", description: "Due on or after this day (YYYY-MM-DD)" },
      { name: "due-to", type: "string", description: "Due on or before this day (YYYY-MM-DD)" },
      ...PAGE5
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/tasks${query({ agent: agent(c), list: str(c, "list"), state: str(c, "state"), status: str(c, "status"), q: str(c, "q"), assignee: str(c, "assignee"), priority: str(c, "priority"), dueFrom: str(c, "due-from"), dueTo: str(c, "due-to"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(c, answer, () => lines4(answer.tasks.map(taskRow), TASK_HEAD, "No tasks") + more3(answer));
    }
  },
  {
    path: ["tasks", "get"],
    summary: "Show one task",
    example: "agenticid tasks get tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const { task: t } = await c.call(
        "GET",
        `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`
      );
      show(
        c,
        { task: t },
        () => `${t.title}
Id        ${t.id}
List      ${t.list.name} (${t.list.access})
Status    ${t.status}
Priority  ${t.priority}
Due       ${t.dueDate ?? "none"}
Assignee  ${t.assignee ? `${t.assignee.name} (${t.assignee.slug})` : "unassigned"}
${t.notes ? `
${t.notes}
` : ""}`
      );
    }
  },
  {
    path: ["tasks", "create"],
    summary: "Add a task to a list",
    example: 'agenticid tasks create --list tl_abc123 --title "Send invoice" --assignee ada --due 2026-12-20 --priority high',
    positionals: [],
    flags: [AGENT, { name: "list", type: "string", description: "The list (tl_\u2026)" }, ...TASK_FLAGS],
    auth: true,
    run: async (c) => {
      need(c, "title");
      const answer = await c.call("POST", `/v1/tasks${query({ agent: agent(c) })}`, {
        list: need(c, "list"),
        ...taskBody(c)
      });
      show(c, answer, () => `Created ${answer.task.title} (${answer.task.id})
`);
    }
  },
  {
    path: ["tasks", "update"],
    summary: "Change a task (title, notes, assignee, due date, status, priority)",
    example: "agenticid tasks update tk_abc123 --status in_progress --due none",
    positionals: [TASK_ARG],
    flags: [AGENT, ...TASK_FLAGS],
    auth: true,
    run: async (c) => {
      const body = taskBody(c);
      if (Object.keys(body).length === 0) {
        throw new CliError(
          "usage",
          "Give at least one thing to change, such as --title or --status",
          EXIT.usage
        );
      }
      const answer = await c.call(
        "PATCH",
        `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`,
        body
      );
      show(c, answer, () => `Updated ${answer.task.title} (${answer.task.id})
`);
    }
  },
  {
    path: ["tasks", "done"],
    summary: "Mark a task done (the same as `tasks update --status done`)",
    example: "agenticid tasks done tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`, {
        status: "done"
      });
      show(c, answer, () => `Done: ${answer.task.title}
`);
    }
  },
  {
    path: ["tasks", "reopen"],
    summary: "Reopen a done task (the same as `tasks update --status todo`)",
    example: "agenticid tasks reopen tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`, {
        status: "todo"
      });
      show(c, answer, () => `Reopened: ${answer.task.title}
`);
    }
  },
  {
    path: ["tasks", "delete"],
    summary: "Delete a task",
    example: "agenticid tasks delete tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "DELETE",
        `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`
      );
      show(c, answer, () => "Deleted\n");
    }
  }
];

// cli/src/repos-commands.ts
var REPO_ARG = {
  name: "repository",
  description: "Repository id (rp_\u2026, see `repos list`)",
  required: true
};
var REF = {
  name: "ref",
  type: "string",
  description: "A branch, tag or commit id (default: the default branch)"
};
var LIMIT = { name: "limit", type: "number", description: "How many (at most 100)" };
var usage4 = (message) => new CliError("usage", message, EXIT.usage);
var repo = (c) => `/v1/repos/${enc(c, 0)}`;
var lines5 = (rows, head, empty) => rows.length > 0 ? table(rows, head) : `${empty}
`;
var iso3 = (ms) => ms === null ? "" : new Date(ms).toISOString().replace("T", " ").replace(/:\d\d\.\d+Z$/, "Z");
var firstLine = (text) => clip(text.split("\n")[0] ?? "", 72);
var repoLine = (r) => `${r.name}  (${r.id})
${r.description ? `${r.description}
` : ""}Owner    ${r.owner.name}
You      ${r.role}
Branch   ${r.defaultBranch}
Link     ${r.url}
Clone    ${r.cloneUrl}
`;
var grantLine = (g) => `${g.subject.name} (${g.subject.type}) has ${g.role}: ${g.id}
`;
var role = (c) => {
  const value = need(c, "role");
  if (value !== "read" && value !== "write") throw usage4("--role must be read or write");
  return value;
};
async function subject(c) {
  const [agent2, team2, user] = [str(c, "agent"), str(c, "team"), str(c, "user")];
  if ([agent2, team2, user].filter((v) => v !== void 0).length !== 1) {
    throw usage4("Name exactly one of --agent, --team or --user");
  }
  if (agent2 !== void 0) return { subjectType: "agent", subjectId: await agentId(c, agent2) };
  if (team2 !== void 0) return { subjectType: "team", subjectId: await teamId(c, team2) };
  if (user.startsWith("us_")) return { subjectType: "user", subjectId: user };
  const { people: people2 } = await c.call("GET", `${repo(c)}/access/candidates`);
  const found = people2.find((p) => p.email.toLowerCase() === user.toLowerCase());
  if (!found) {
    throw new CliError(
      "not_found",
      `No person "${user}" to share with (they must be a member who has signed in)`,
      EXIT.refused
    );
  }
  return { subjectType: "user", subjectId: found.id };
}
var reposCommands = [
  {
    path: ["repos", "list"],
    summary: "List your Git repositories and those shared with you",
    example: "agenticid repos list --scope shared",
    positionals: [],
    flags: [{ name: "scope", type: "string", description: "mine or shared (default: both)" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/repos${query({ scope: str(c, "scope") })}`);
      show(
        c,
        answer,
        () => lines5(
          answer.repositories.map((r) => [r.id, r.name, r.role, r.owner.name]),
          ["ID", "NAME", "ROLE", "OWNER"],
          "No repositories"
        )
      );
    }
  },
  {
    path: ["repos", "create"],
    summary: "Create a private Git repository",
    example: 'agenticid repos create warehouse-sync --description "Nightly stock sync"',
    positionals: [
      {
        name: "name",
        description: "Letters, digits, dots, dashes and underscores",
        required: true
      }
    ],
    flags: [{ name: "description", type: "string", description: "What it is for" }],
    auth: true,
    run: async (c) => {
      const description = str(c, "description");
      const answer = await c.call("POST", "/v1/repos", {
        name: c.parsed.positionals[0],
        ...description === void 0 ? {} : { description }
      });
      show(c, answer, () => repoLine(answer.repository));
    }
  },
  {
    path: ["repos", "get"],
    summary: "One repository, your role and its links (Read)",
    example: "agenticid repos get rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", repo(c));
      show(c, answer, () => repoLine(answer.repository));
    }
  },
  {
    path: ["repos", "connect"],
    summary: "How to connect to a repository with Git (Read)",
    example: "agenticid repos connect rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/connection`);
      const x = answer.connection;
      show(
        c,
        answer,
        () => `Remote     ${x.cloneUrl}
Username   ${x.username}
Password   ${x.password}
Scopes     ${x.tokenScopes.join(", ")}

${x.commands.clone}
# or, with the token in AGENTICID_GIT_TOKEN:
${x.commands.cloneWithToken}
`
      );
    }
  },
  {
    path: ["repos", "branches", "list"],
    summary: "List a repository's branches (Read)",
    example: "agenticid repos branches list rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/branches`);
      show(
        c,
        answer,
        () => lines5(
          answer.branches.map((b) => [b.name, b.sha.slice(0, 7), b.default ? "default" : ""]),
          ["BRANCH", "COMMIT", ""],
          "No branches yet"
        )
      );
    }
  },
  {
    path: ["repos", "files", "list"],
    summary: "List the files of a folder, at a branch or commit (Read)",
    example: "agenticid repos files list rp_abc123 --path src",
    positionals: [REPO_ARG],
    flags: [REF, { name: "path", type: "string", description: "A folder (default: the root)" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `${repo(c)}/files${query({ ref: str(c, "ref"), path: str(c, "path") })}`
      );
      show(
        c,
        answer,
        () => lines5(
          answer.entries.map((e) => [
            e.type === "folder" ? `${e.name}/` : e.name,
            e.lastCommit ? firstLine(e.lastCommit.message) : ""
          ]),
          ["NAME", "LAST COMMIT"],
          answer.commit ? "No files" : "This repository is empty"
        )
      );
    }
  },
  {
    path: ["repos", "download"],
    summary: "Stream a repository file to disk, including files above the JSON preview limit",
    example: "agenticid repos download rp_abc123 --path README.md --out README.md",
    positionals: [REPO_ARG],
    flags: [
      REF,
      { name: "path", type: "string", description: "File path" },
      { name: "out", type: "string", description: "Destination file" },
      { name: "range", type: "string", description: "Byte range, for example bytes=0-1023" }
    ],
    run: async (c) => {
      const file = need(c, "out");
      const range = str(c, "range");
      const data = await c.call(
        "GET",
        `${repo(c)}/content${query({ path: need(c, "path"), ref: str(c, "ref") })}`,
        void 0,
        void 0,
        true,
        { headers: range ? { range } : {} }
      );
      await c.io.writeFile(file, data);
      c.io.out(`${JSON.stringify({ file })}
`);
    }
  },
  {
    path: ["repos", "files", "get"],
    summary: "Print a file (Read)",
    example: "agenticid repos files get rp_abc123 README.md",
    positionals: [
      REPO_ARG,
      { name: "path", description: "The file, like src/index.ts", required: true }
    ],
    flags: [REF],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `${repo(c)}/file${query({ path: c.parsed.positionals[1], ref: str(c, "ref") })}`
      );
      const f = answer.file;
      show(
        c,
        answer,
        () => f.content === null ? `${f.path} is ${f.size} bytes: clone the repository to read it
` : f.encoding === "base64" ? `${f.path} is binary, ${f.size} bytes (use --json for its base64)
` : f.content
      );
    }
  },
  {
    path: ["repos", "commits", "list"],
    summary: "List commits, newest first (Read)",
    example: "agenticid repos commits list rp_abc123 --ref main --limit 20",
    positionals: [REPO_ARG],
    flags: [
      REF,
      LIMIT,
      {
        name: "offset",
        type: "number",
        description: "Skip this many (the `next` value of the previous page)"
      }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `${repo(c)}/commits${query({ ref: str(c, "ref"), limit: num(c, "limit"), offset: num(c, "offset") })}`
      );
      show(
        c,
        answer,
        () => lines5(
          answer.commits.map((x) => [
            x.sha.slice(0, 7),
            x.author.name,
            iso3(x.authoredAt),
            firstLine(x.message)
          ]),
          ["COMMIT", "AUTHOR", "WHEN", "MESSAGE"],
          "No commits yet"
        ) + (answer.next === null ? "" : `More: --offset ${answer.next}
`)
      );
    }
  },
  {
    path: ["repos", "commits", "get"],
    summary: "One commit (Read)",
    example: "agenticid repos commits get rp_abc123 0123456789abcdef0123456789abcdef01234567",
    positionals: [
      REPO_ARG,
      { name: "sha", description: "The full 40 character commit id", required: true }
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/commits/${enc(c, 1)}`);
      const x = answer.commit;
      show(
        c,
        answer,
        () => `commit ${x.sha}
Author  ${x.author.name} <${x.author.email}>
Date    ${iso3(x.authoredAt)}

${x.message.trim()}

${x.changes.map((f) => `${f.change.padEnd(9)}${f.path}`).join("\n")}${x.changesTruncated ? "\n(more files not shown)" : ""}
`
      );
    }
  },
  {
    path: ["repos", "access", "list"],
    summary: "Who has access to a repository (owner)",
    example: "agenticid repos access list rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/access`);
      show(
        c,
        answer,
        () => `Owner ${answer.owner.name}
${lines5(
          answer.access.map((g) => [g.id, g.subject.name, g.subject.type, g.role]),
          ["GRANT", "NAME", "TYPE", "ROLE"],
          "Not shared"
        )}`
      );
    }
  },
  {
    path: ["repos", "access", "candidates"],
    summary: "The agents, teams and people a repository can be shared with (owner)",
    example: "agenticid repos access candidates rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/access/candidates`);
      const rows = [
        ...answer.agents.map((a) => ["agent", a.id, a.name]),
        ...answer.teams.map((t) => ["team", t.id, t.name]),
        ...answer.people.map((p) => ["user", p.id, `${p.name} <${p.email}>`])
      ];
      show(c, answer, () => lines5(rows, ["TYPE", "ID", "NAME"], "Nobody to share with"));
    }
  },
  {
    path: ["repos", "access", "grant"],
    summary: "Give an agent, team or person Read or Write (owner)",
    example: [
      "agenticid repos access grant rp_abc123 --agent ada --role read",
      "agenticid repos access grant rp_abc123 --team Finance --role write",
      "agenticid repos access grant rp_abc123 --user ada@example.com --role read"
    ].join("\n"),
    positionals: [REPO_ARG],
    flags: [
      { name: "agent", type: "string", description: "Agent id, slug or address" },
      { name: "team", type: "string", description: 'Team id or name, like "All Agents"' },
      { name: "user", type: "string", description: "A person: user id (us_\u2026) or email" },
      { name: "role", type: "string", description: "read or write" }
    ],
    auth: true,
    run: async (c) => {
      const wanted = role(c);
      const answer = await c.call("POST", `${repo(c)}/access`, {
        ...await subject(c),
        role: wanted
      });
      show(c, answer, () => grantLine(answer.grant));
    }
  },
  {
    path: ["repos", "access", "update"],
    summary: "Change a grant between Read and Write (owner)",
    example: "agenticid repos access update rp_abc123 rg_abc123 --role read",
    positionals: [
      REPO_ARG,
      { name: "grant", description: "Grant id (rg_\u2026, see `repos access list`)", required: true }
    ],
    flags: [{ name: "role", type: "string", description: "read or write" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `${repo(c)}/access/${enc(c, 1)}`, {
        role: role(c)
      });
      show(c, answer, () => grantLine(answer.grant));
    }
  },
  {
    path: ["repos", "access", "revoke"],
    summary: "Remove a grant (owner)",
    example: "agenticid repos access revoke rp_abc123 rg_abc123",
    positionals: [REPO_ARG, { name: "grant", description: "Grant id (rg_\u2026)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `${repo(c)}/access/${enc(c, 1)}`);
      show(c, answer, () => `Removed ${answer.id}
`);
    }
  },
  {
    path: ["repos", "tokens", "list"],
    summary: "Your Git tokens for a repository (never anyone else's)",
    example: "agenticid repos tokens list rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/tokens`);
      show(
        c,
        answer,
        () => lines5(
          answer.tokens.map((t) => [t.id, t.prefix, t.scope, t.status, iso3(t.expiresAt)]),
          ["ID", "TOKEN", "SCOPE", "STATUS", "EXPIRES"],
          "No tokens yet"
        )
      );
    }
  },
  {
    path: ["repos", "tokens", "create"],
    summary: "Create a Git token for yourself; its secret is printed once",
    example: "agenticid repos tokens create rp_abc123 --scope write --expires-in 3600",
    positionals: [REPO_ARG],
    flags: [
      {
        name: "scope",
        type: "string",
        description: "read (clone, fetch, pull) or write (also push)"
      },
      { name: "expires-in", type: "number", description: "Seconds, 60 to 7776000 (default 86400)" }
    ],
    auth: true,
    run: async (c) => {
      const scope = need(c, "scope");
      if (scope !== "read" && scope !== "write") throw usage4("--scope must be read or write");
      const expiresIn = num(c, "expires-in");
      const answer = await c.call("POST", `${repo(c)}/tokens`, {
        scope,
        ...expiresIn === void 0 ? {} : { expiresIn }
      });
      show(
        c,
        answer,
        () => `${answer.secret}

Shown once. Use it as the Git password (any username). It expires ${iso3(answer.token.expiresAt)}.
`
      );
    }
  },
  {
    path: ["repos", "tokens", "revoke"],
    summary: "Revoke one of your Git tokens",
    example: "agenticid repos tokens revoke rp_abc123 rt_abc123",
    positionals: [
      REPO_ARG,
      { name: "token", description: "Token id (rt_\u2026, see `repos tokens list`)", required: true }
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `${repo(c)}/tokens/${enc(c, 1)}`);
      show(c, answer, () => `Revoked ${answer.id}
`);
    }
  },
  {
    path: ["repos", "activity"],
    summary: "What happened to a repository, as far as you may see it",
    example: "agenticid repos activity rp_abc123",
    positionals: [REPO_ARG],
    flags: [
      LIMIT,
      { name: "cursor", type: "string", description: "The `next` value of the previous page" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `${repo(c)}/activity${query({ limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => lines5(
          answer.events.map((e) => [
            e.at.replace("T", " ").slice(0, 16),
            e.title,
            e.actor.name,
            [e.subject?.name, e.detail].filter(Boolean).join(" \xB7 ")
          ]),
          ["WHEN", "WHAT", "BY", "ABOUT"],
          "Nothing yet"
        ) + (answer.next ? `More: --cursor ${answer.next}
` : "")
      );
    }
  }
];

// cli/src/search-commands.ts
var searchCommands = [
  {
    path: ["search"],
    summary: "Search drive files, mail, database rows, tasks, calendar events and agents you may open, by keyword and meaning",
    example: 'agenticid search "invoice from March" --in drive --limit 10',
    positionals: [
      {
        name: "query",
        description: "What to look for. Quote it when it has spaces. A typed in:<scope> works too",
        required: true
      }
    ],
    flags: [
      {
        name: "in",
        type: "string",
        description: "Where: all (default), drive, inbox, databases, tasks, calendar, agents, or the reference or link of a drive, folder, database, table, task list, calendar or inbox"
      },
      { name: "limit", type: "number", description: "Results per page (default 20, at most 50)" },
      {
        name: "cursor",
        type: "string",
        description: "`next` from the previous page of the same search"
      }
    ],
    auth: true,
    run: async (c) => {
      const text = pos(c, 0)?.trim();
      if (!text) throw new CliError("usage", "Give something to search for", EXIT.usage);
      const answer = await c.call(
        "GET",
        `/v1/search${query({ query: text, scope: str(c, "in"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => `Searching ${answer.scope.label}
${answer.results.length > 0 ? `${table(
          answer.results.map((r) => [
            r.typeLabel,
            clip(r.title, 40),
            clip(r.path.map((p) => p.label).join(" > "), 40),
            r.date ? when(r.date) : "",
            r.url
          ]),
          ["TYPE", "TITLE", "IN", "CHANGED", "LINK"]
        ) + answer.results.map((r) => `
${clip(r.title, 40)}: ${r.snippet}`).join("")}
` : "No results\n"}${answer.next ? `More: --cursor ${answer.next}
` : ""}`
      );
    }
  }
];

// cli/src/workspace-commands.ts
var field = (name, description) => ({ name, description, type: "string" });
var slugArg = { name: "slug", required: true, description: "Workspace part of the mail address" };
var usage5 = (message) => new CliError("usage", message, EXIT.usage);
function member(c) {
  if (c.apiUrl !== "https://app.agenticid.cloud" && c.parsed.flags["api-url"] !== c.apiUrl) {
    throw usage5("Specify a custom server explicitly with --api-url for a member session");
  }
  const token = c.io.env.AGENTICID_SESSION_TOKEN?.trim();
  if (!token) {
    throw new CliError(
      "not_signed_in",
      "Set AGENTICID_SESSION_TOKEN to a short-lived member session",
      EXIT.signIn
    );
  }
  return token;
}
async function request(c, path, body) {
  const session = !c.key && c.io.env.AGENTICID_SESSION_TOKEN ? member(c) : void 0;
  const result = await c.call(
    body ? "PATCH" : "GET",
    `${session ? "/api" : "/v1"}/workspace/${path}`,
    body,
    session,
    false,
    session ? { headers: { origin: new URL(c.apiUrl).origin } } : void 0
  );
  c.io.out(pretty(result));
}
async function logoFile(c, file) {
  const type = { png: "png", svg: "svg+xml", webp: "webp" }[file.split(".").pop().toLowerCase()];
  if (!type) throw usage5("Choose an SVG, PNG or WebP");
  const bytes2 = await c.io.readFile(file);
  if (bytes2.length >= 512 * 1024) throw usage5("Choose a logo under 512 KiB");
  return `data:image/${type};base64,${Buffer.from(bytes2).toString("base64")}`;
}
var workspaceCommands = [
  {
    path: ["workspace", "address"],
    summary: "Show the workspace mail suffix and next allowed change",
    example: "agenticid workspace address",
    positionals: [],
    flags: [],
    run: (c) => request(c, "address")
  },
  {
    path: ["workspace", "check"],
    summary: "Check address availability and see the reason for a refusal",
    example: "agenticid workspace check acme-labs",
    positionals: [slugArg],
    flags: [],
    run: (c) => request(c, `availability${query({ slug: pos(c, 0) })}`)
  },
  {
    path: ["workspace", "create"],
    summary: "Create a workspace as an eligible signed-in member using AGENTICID_SESSION_TOKEN",
    example: 'agenticid workspace create acme-labs --name "Acme Labs"',
    positionals: [slugArg],
    flags: [field("name", "Workspace name")],
    run: async (c) => {
      const result = await c.call(
        "POST",
        "/api/workspaces",
        { name: need(c, "name"), slug: pos(c, 0) },
        member(c),
        false,
        { headers: { origin: new URL(c.apiUrl).origin } }
      );
      c.io.out(pretty(result));
    }
  },
  {
    path: ["workspace", "rename"],
    summary: "Change all agent addresses once per 24 hours (Admin). The old addresses stop receiving mail.",
    example: "agenticid workspace rename acme-labs --from acme-studio --yes",
    positionals: [slugArg],
    flags: [field("from", "Current workspace mail suffix"), YES],
    run: async (c) => {
      const currentSlug = need(c, "from");
      const slug = pos(c, 0);
      if (!bool(c, "yes")) {
        throw usage5(
          `${currentSlug} \u2192 ${slug}. All old agent addresses stop receiving mail. Confirm with --yes`
        );
      }
      await request(c, "address", { currentSlug, slug, confirm: true });
    }
  },
  {
    path: ["workspace", "branding"],
    summary: "Show the workspace header, colours and current logo URL",
    example: "agenticid workspace branding",
    positionals: [],
    flags: [],
    run: (c) => request(c, "branding")
  },
  {
    path: ["workspace", "brand"],
    summary: "Change workspace branding (Admin)",
    example: 'agenticid workspace brand --header on --accent "#2563eb" --background "#18181b" --text "#ffffff" --logo mark.svg',
    positionals: [],
    flags: [
      field("header", "Public header on or off"),
      field("accent", "Accent #rrggbb"),
      field("background", "Header background #rrggbb"),
      field("text", "Header text #rrggbb"),
      field("logo", "SVG, PNG or WebP under 512 KiB"),
      { name: "reset-logo", type: "boolean", description: "Remove the custom logo" }
    ],
    run: async (c) => {
      const header = str(c, "header");
      const file = str(c, "logo");
      const reset = bool(c, "reset-logo");
      if (file && reset) throw usage5("Choose --logo or --reset-logo");
      if (header !== void 0 && header !== "on" && header !== "off") {
        throw usage5("--header must be on or off");
      }
      await request(c, "branding", {
        publicHeader: header === void 0 ? void 0 : header === "on",
        accent: str(c, "accent"),
        headerBackground: str(c, "background"),
        headerText: str(c, "text"),
        logo: file ? await logoFile(c, file) : reset ? null : void 0
      });
    }
  },
  {
    path: ["workspace", "logo"],
    summary: "Save a published logo using the last segment of its URL",
    example: "agenticid workspace logo <token> --out logo.svg",
    positionals: [{ name: "token", description: "Current logo link token", required: true }],
    flags: [field("out", "Destination file")],
    run: async (c) => {
      const file = need(c, "out");
      const data = await c.call(
        "GET",
        `/v1/workspace/logo/${enc(c, 0)}`,
        void 0,
        void 0,
        true,
        { anonymous: true }
      );
      await c.io.writeFile(file, data);
      c.io.out(pretty({ file }));
    }
  }
];

// cli/src/commands.ts
var TYPES = {
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  html: "text/html",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif"
};
var base64 = (bytes2) => Buffer.from(bytes2).toString("base64");
async function bodyOf(c) {
  const text = str(c, "text");
  const textFile = str(c, "text-file");
  if (text !== void 0 && textFile !== void 0) {
    throw new CliError("usage", "Use --text or --text-file, not both", EXIT.usage);
  }
  let body;
  if (textFile !== void 0) {
    body = textFile === "-" ? await c.io.stdin() : new TextDecoder().decode(await readUserFile(c.io, textFile));
  } else if (text !== void 0) {
    body = text === "-" ? await c.io.stdin() : text;
  }
  if (!body?.trim()) {
    throw new CliError(
      "usage",
      "Give the message with --text, --text-file or `--text -` (standard input)",
      EXIT.usage
    );
  }
  const htmlFile = str(c, "html-file");
  const html = htmlFile ? new TextDecoder().decode(await readUserFile(c.io, htmlFile)) : void 0;
  const attachments = [];
  for (const path of list(c, "attach")) {
    const bytes2 = await readUserFile(c.io, path);
    const filename = path.split("/").pop();
    const type = TYPES[filename.split(".").pop().toLowerCase()];
    attachments.push({ filename, ...type ? { contentType: type } : {}, content: base64(bytes2) });
  }
  return {
    text: body,
    ...html ? { html } : {},
    ...attachments.length > 0 ? { attachments } : {}
  };
}
var bodyFlags = [
  {
    name: "text",
    type: "string",
    description: "Message text, or - to read it from standard input"
  },
  {
    name: "text-file",
    type: "string",
    description: "Read the message text from a file, or - for standard input"
  },
  { name: "html-file", type: "string", description: "Optional HTML version, read from a file" },
  {
    name: "attach",
    type: "list",
    description: "Attach a file (repeat the flag or separate paths with commas; 10 files, 10 MiB in all)"
  }
];
function sentLine(answer) {
  const m = answer.message;
  const rejected = answer.rejected ?? [];
  let out = `Sent ${m.id} to ${people(m.to)}${m.cc.length > 0 ? ` (cc ${people(m.cc)})` : ""}
Thread ${m.threadId}
`;
  if (rejected.length > 0) {
    out += `Not accepted: ${rejected.map((r) => `${r.address} (${r.code})`).join(", ")}
`;
  }
  return out;
}
var agentRow = (a) => [a.slug, a.displayName, a.status, a.address ?? "", a.title ?? ""];
var roleFlag = {
  name: "role",
  type: "string",
  description: "Admin only: agent or admin. Changes access for every key of the agent immediately."
};
var agentFlags = [
  { name: "name", type: "string", description: "Display name" },
  { name: "title", type: "string", description: "Job title" },
  { name: "team", type: "string", description: "Team" },
  { name: "manager", type: "string", description: "Manager: an agent id or slug, or `none`" },
  {
    name: "can-create-teams",
    type: "boolean",
    description: "Whether the agent may create teams (--no-can-create-teams switches it off; manager key)"
  },
  ...avatarOptions
];
async function profileFields(c) {
  const out = {};
  const avatar = avatarFlags(c);
  if (avatar) out.avatar = avatar;
  if (c.parsed.flags["can-create-teams"] !== void 0) {
    out.canCreateTeams = c.parsed.flags["can-create-teams"];
  }
  if (str(c, "name") !== void 0) out.displayName = str(c, "name");
  if (str(c, "title") !== void 0) out.title = str(c, "title");
  if (str(c, "team") !== void 0) out.team = str(c, "team");
  const manager = str(c, "manager");
  if (manager !== void 0) out.managerId = manager === "none" ? null : await agentId(c, manager);
  return out;
}
var MCP_URL_PATH = "/mcp";
function mcpConfig(c) {
  const url = `${c.apiUrl}${MCP_URL_PATH}`;
  const key = bool(c, "with-key") && c.key ? c.key : "<your AgenticID key>";
  const format = str(c, "format") ?? "all";
  const snippets = {
    openbot: {
      name: "agenticid",
      url,
      headers: { Authorization: `Bearer ${key}` },
      note: "Save it as an MCP server in OpenBot (save_mcp_server) with this Authorization header"
    },
    "claude-code": `claude mcp add --transport http agenticid ${url} --header "Authorization: Bearer ${key}"`,
    json: {
      mcpServers: { agenticid: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } }
    }
  };
  if (format !== "all" && !(format in snippets)) {
    throw new CliError("usage", "--format is openbot, claude-code or json", EXIT.usage);
  }
  const chosen = format === "all" ? snippets : { [format]: snippets[format] };
  if (c.json) return void c.io.out(pretty(chosen));
  const parts = Object.entries(chosen).map(
    ([name, value]) => `# ${name}
${typeof value === "string" ? value : JSON.stringify(value, null, 2)}
`
  );
  c.io.out(parts.join("\n"));
}
var base = [
  {
    path: ["console", "read"],
    summary: "Read one workspace section using a member session",
    example: "agenticid console read audit --offset 25",
    positionals: [
      {
        name: "part",
        required: true,
        description: "counts, days, total, storage, busiest, activity, audit, domain, directory, org, agent, reports, people, keys or message"
      }
    ],
    flags: [
      { name: "offset", type: "number", description: "Rows to skip (pages of 25)" },
      { name: "slug", type: "string", description: "Agent for agent, reports or keys" },
      { name: "message", type: "string", description: "Message ID for message" }
    ],
    run: async (c) => {
      const part = pos(c, 0);
      if (!/^[a-z]+$/.test(part)) throw new CliError("usage", "Invalid section name", EXIT.usage);
      const token = c.io.env.AGENTICID_SESSION_TOKEN?.trim();
      if (!token) {
        throw new CliError(
          "not_signed_in",
          "Set AGENTICID_SESSION_TOKEN to a short-lived member session",
          EXIT.signIn
        );
      }
      if (c.apiUrl !== "https://app.agenticid.cloud" && c.parsed.flags["api-url"] !== c.apiUrl) {
        throw new CliError(
          "usage",
          "Specify a custom server explicitly with --api-url for a member session",
          EXIT.usage
        );
      }
      const params = query({
        offset: num(c, "offset"),
        slug: str(c, "slug"),
        message: str(c, "message")
      });
      const data = await c.call("GET", `/api/console${params}`, void 0, token, false, {
        headers: { "x-console-part": part }
      });
      c.io.out(pretty(data));
    }
  },
  {
    path: ["whoami"],
    summary: "Show the agent this key belongs to",
    example: "agenticid whoami --json",
    positionals: [],
    flags: [],
    auth: true,
    run: async (c) => {
      const me = await c.call("GET", "/v1/me");
      const data = {
        ...me,
        workspace: c.workspace,
        agentKey: c.agent,
        apiUrl: c.apiUrl,
        keySource: c.keySource
      };
      show(
        c,
        data,
        () => `${me.agent.displayName} <${me.agent.address}>
Id       ${me.agent.id}
Role     ${me.agent.role ?? "agent"}
Status   ${me.agent.status}
Scopes   ${me.scopes.join(" ")}
Workspace ${c.workspace} (${sourceLabel(c)})
API      ${c.apiUrl}
`
      );
    }
  },
  {
    path: ["mail", "list"],
    summary: "List your mail, newest first",
    example: "agenticid mail list --unread --limit 10",
    positionals: [],
    flags: [
      { name: "direction", type: "string", description: "in (received) or out (sent)" },
      { name: "unread", type: "boolean", description: "Only received mail you have not read" },
      { name: "thread", type: "string", description: "Only messages of this thread id" },
      { name: "q", type: "string", description: "Subject or sender contains this text" },
      { name: "limit", type: "number", description: "How many (1 to 100, default 25)" },
      { name: "cursor", type: "string", description: "The `next` value of the previous page" }
    ],
    auth: true,
    run: async (c) => {
      const direction = str(c, "direction");
      if (direction && !["in", "out"].includes(direction)) {
        throw new CliError("usage", "--direction is in or out", EXIT.usage);
      }
      const answer = await c.call(
        "GET",
        `/v1/me/messages${query({ direction, unread: c.parsed.flags.unread === true ? true : void 0, thread: str(c, "thread"), q: str(c, "q"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(c, answer, () => {
        if (answer.messages.length === 0) return "No messages\n";
        const rows = answer.messages.map((m) => [
          m.id,
          when(m.at),
          m.direction === "out" ? "sent" : m.read ? "read" : "NEW",
          clip(person(m.direction === "out" ? m.to[0] : m.from), 32),
          clip(m.subject, 60)
        ]);
        return table(rows, ["ID", "WHEN", "", "WITH", "SUBJECT"]) + (answer.next ? `More: --cursor ${answer.next}
` : "");
      });
    }
  },
  {
    path: ["mail", "read"],
    summary: "Read one message",
    example: "agenticid mail read msg_abc123",
    positionals: [{ name: "id", description: "Message id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/me/messages/${enc(c, 0)}`);
      const m = answer.message;
      show(c, answer, () => {
        const files = m.files.length > 0 ? `Files    ${m.files.map((f) => `${f.filename} (${f.id}, ${f.sizeBytes} bytes)`).join(", ")}
` : "";
        return `From     ${person(m.from)}
To       ${people(m.to)}
${m.cc.length > 0 ? `Cc       ${people(m.cc)}
` : ""}Date     ${when(m.at)}
Subject  ${m.subject}
Thread   ${m.threadId}
${files}
${m.body}
`;
      });
    }
  },
  {
    path: ["mail", "send"],
    summary: "Send a new email from your own address",
    example: 'agenticid mail send --to ada@example.com --subject "Invoice" --text "Attached." --attach invoice.pdf',
    positionals: [],
    flags: [
      {
        name: "to",
        type: "list",
        description: "Recipient (repeat the flag or separate with commas)"
      },
      { name: "cc", type: "list", description: "Cc recipient" },
      { name: "bcc", type: "list", description: "Bcc recipient" },
      { name: "subject", type: "string", description: "Subject (one line)" },
      ...bodyFlags
    ],
    auth: true,
    run: async (c) => {
      if (list(c, "to").length === 0) throw new CliError("usage", "--to is required", EXIT.usage);
      const subject2 = need(c, "subject");
      const payload = {
        to: list(c, "to"),
        cc: list(c, "cc"),
        bcc: list(c, "bcc"),
        subject: subject2,
        ...await bodyOf(c)
      };
      const answer = await c.call("POST", "/v1/me/messages", payload);
      show(c, answer, () => sentLine(answer));
    }
  },
  {
    path: ["mail", "reply"],
    summary: "Answer a message in its thread",
    example: 'agenticid mail reply msg_abc123 --text "Thanks, done." --all',
    positionals: [{ name: "id", description: "Id of the message to answer", required: true }],
    flags: [
      { name: "all", type: "boolean", description: "Also answer everyone else on the message" },
      ...bodyFlags
    ],
    auth: true,
    run: async (c) => {
      const payload = { replyAll: bool(c, "all"), ...await bodyOf(c) };
      const answer = await c.call("POST", `/v1/me/messages/${enc(c, 0)}/reply`, payload);
      show(c, answer, () => sentLine(answer));
    }
  },
  {
    path: ["mail", "threads"],
    summary: "List your conversations, latest first",
    example: "agenticid mail threads --limit 5",
    positionals: [],
    flags: [
      { name: "limit", type: "number", description: "How many (1 to 100, default 25)" },
      { name: "cursor", type: "string", description: "The `next` value of the previous page" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/me/threads${query({ limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(c, answer, () => {
        if (answer.threads.length === 0) return "No conversations\n";
        const rows = answer.threads.map((t) => [
          t.id,
          when(t.lastAt),
          String(t.messageCount),
          t.unreadCount ? `${t.unreadCount} new` : "",
          clip(t.subject, 60)
        ]);
        return table(rows, ["ID", "LAST", "MSGS", "UNREAD", "SUBJECT"]) + (answer.next ? `More: --cursor ${answer.next}
` : "");
      });
    }
  },
  {
    path: ["mail", "thread"],
    summary: "Read a whole conversation, oldest message first",
    example: "agenticid mail thread msg_abc123",
    positionals: [{ name: "id", description: "Thread id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/me/threads/${enc(c, 0)}`);
      show(
        c,
        answer,
        () => answer.thread.messages.map(
          (m) => `--- ${m.direction === "out" ? "sent" : "received"} ${when(m.at)}  ${m.id}
From ${person(m.from)}
To   ${people(m.to)}

${m.body}
`
        ).join("\n")
      );
    }
  },
  {
    path: ["mail", "mark"],
    summary: "Mark a received message read or unread",
    example: "agenticid mail mark msg_abc123 --unread",
    positionals: [{ name: "id", description: "Message id", required: true }],
    flags: [
      { name: "read", type: "boolean", description: "Mark it read (the default)" },
      { name: "unread", type: "boolean", description: "Mark it unread" }
    ],
    auth: true,
    run: async (c) => {
      if (bool(c, "read") && bool(c, "unread")) {
        throw new CliError("usage", "Use --read or --unread, not both", EXIT.usage);
      }
      const answer = await c.call("PATCH", `/v1/me/messages/${enc(c, 0)}`, {
        read: !bool(c, "unread")
      });
      show(c, answer, () => `${answer.message.id} is ${answer.message.read ? "read" : "unread"}
`);
    }
  },
  {
    path: ["mail", "attachment"],
    summary: "Download one file of a message",
    example: "agenticid mail attachment msg_abc123 att_def456 --out invoice.pdf",
    positionals: [
      { name: "id", description: "Message id", required: true },
      { name: "attachmentId", description: "File id (see `mail read`)", required: true }
    ],
    flags: [
      {
        name: "out",
        type: "string",
        description: "Save to this path (otherwise the bytes go to standard output)"
      }
    ],
    auth: true,
    run: async (c) => {
      const bytes2 = await c.call(
        "GET",
        `/v1/me/messages/${enc(c, 0)}/attachments/${enc(c, 1)}`,
        void 0,
        void 0,
        true
      );
      const out = str(c, "out");
      if (!out) return void c.io.bytes(bytes2);
      await c.io.writeFile(out, bytes2);
      show(
        c,
        { path: out, sizeBytes: bytes2.length },
        () => `Saved ${out} (${bytes2.length} bytes)
`
      );
    }
  },
  {
    path: ["agents", "list"],
    summary: "List the agents of your workspace, with search, a team filter and pages",
    example: "agenticid agents list --team Research --q ada --limit 10",
    positionals: [],
    flags: [
      { name: "q", type: "string", description: "Name, slug, title or team contains this text" },
      {
        name: "team",
        type: "string",
        description: "Only members of this team (id or name); All Agents (tm_all_\u2026) lists every active agent"
      },
      {
        name: "status",
        type: "string",
        description: "active, suspended, deactivated or all (default all)"
      },
      { name: "limit", type: "number", description: "How many (1 to 200, default 100)" },
      { name: "cursor", type: "string", description: "The `next` value of the previous page" }
    ],
    auth: true,
    run: async (c) => {
      const t = str(c, "team") ? await teamId(c, str(c, "team")) : void 0;
      const answer = await c.call(
        "GET",
        `/v1/agents${query({ q: str(c, "q"), teamId: t, status: str(c, "status"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`
      );
      show(
        c,
        answer,
        () => table(answer.agents.map(agentRow), ["SLUG", "NAME", "STATUS", "ADDRESS", "TITLE"]) + (answer.next ? `More: --cursor ${answer.next}
` : "")
      );
    }
  },
  {
    path: ["agents", "get"],
    summary: "Show one agent",
    example: "agenticid agents get billing-bot",
    positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call(
        "GET",
        `/v1/agents/${encodeURIComponent(await agentId(c, pos(c, 0)))}`
      );
      const a = answer.agent;
      show(
        c,
        answer,
        () => `${a.displayName} <${a.address}>
Id       ${a.id}
Role     ${a.role ?? "agent"}
Status   ${a.status}
Title    ${a.title}
Team     ${a.team}
Manager  ${a.managerId ?? "none"}
`
      );
    }
  },
  {
    path: ["agents", "create"],
    summary: "Create an agent and its mail address (needs a manager key)",
    example: 'agenticid agents create --slug billing-bot --name "Billing Bot" --teams Finance,Research',
    positionals: [],
    flags: [
      {
        name: "slug",
        type: "string",
        description: "The address part: <slug>.<workspace>@mail.agenticid.cloud"
      },
      {
        name: "teams",
        type: "list",
        description: "Teams to join at creation (ids or names, repeat or separate with commas); every agent is in All Agents anyway. --team is the free-text label"
      },
      ...agentFlags
    ],
    auth: true,
    run: async (c) => {
      const teamIds = [];
      for (const ref of list(c, "teams")) teamIds.push(await teamId(c, ref));
      const answer = await c.call("POST", "/v1/agents", {
        slug: need(c, "slug"),
        displayName: need(c, "name"),
        ...teamIds.length > 0 ? { teamIds } : {},
        ...await profileFields(c)
      });
      show(c, answer, () => `Created ${answer.agent.displayName} <${answer.agent.address}>
`);
    }
  },
  {
    path: ["agents", "update"],
    summary: "Change role (Admin) or profile fields (manager)",
    example: 'agenticid agents update billing-bot --title "Accountant"',
    positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
    flags: [...agentFlags, roleFlag],
    auth: true,
    run: async (c) => {
      const fields = await profileFields(c);
      const role2 = str(c, "role");
      if (role2 !== void 0) fields.role = role2;
      if (Object.keys(fields).length === 0) {
        throw new CliError(
          "usage",
          "Give at least one of --name, --title, --team, --manager, --role",
          EXIT.usage
        );
      }
      const answer = await c.call(
        "PATCH",
        `/v1/agents/${encodeURIComponent(await agentId(c, pos(c, 0)))}`,
        fields
      );
      show(c, answer, () => `Updated ${answer.agent.displayName}
`);
    }
  },
  {
    path: ["agents", "deactivate"],
    summary: "Deactivate an agent for good and revoke its keys (needs a manager key)",
    example: "agenticid agents deactivate billing-bot --yes",
    positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
    flags: [YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Deactivating an agent");
      const answer = await c.call(
        "DELETE",
        `/v1/agents/${encodeURIComponent(await agentId(c, pos(c, 0)))}`
      );
      show(c, answer, () => `Deactivated ${answer.agent.displayName}
`);
    }
  },
  {
    path: ["keys", "create"],
    summary: "Admin: add one named key without replacing existing keys",
    example: "agenticid keys create --agent billing --name Invoices",
    positionals: [],
    flags: [
      { name: "agent", type: "string", description: "Required agent id, slug or address" },
      { name: "name", type: "string", description: "Required label for the new key" },
      roleFlag,
      {
        name: "save",
        type: "boolean",
        description: "Save the new key in ~/.agenticid/config.yaml under the agent ID (in the current team) instead of printing it"
      }
    ],
    auth: true,
    run: async (c) => {
      const name = need(c, "name");
      const target = await agentId(c, need(c, "agent"));
      const answer = await c.call("POST", `/v1/agents/${encodeURIComponent(target)}/keys`, {
        name,
        role: str(c, "role")
      });
      if (bool(c, "save")) {
        const config = await readConfig(c.io);
        const workspace = config.workspaces[c.workspace] ??= {};
        workspace.agents = { ...workspace.agents, [target]: { api_key: answer.key, name } };
        config.default_workspace ??= c.workspace;
        await writeConfig(c.io, config);
        return void show(
          c,
          { apiKey: answer.apiKey, saved: true, workspace: c.workspace, agent: target },
          () => `New key ${answer.apiKey?.prefix ?? ""}\u2026 saved to workspace ${c.workspace}, agent ${target}
`
        );
      }
      show(c, answer, () => `New key (shown once): ${answer.key}
`);
    }
  },
  {
    path: ["keys", "list"],
    summary: "List key metadata for yourself or, as Admin, the workspace",
    example: "agenticid keys list",
    positionals: [],
    flags: [
      { name: "agent", type: "string", description: "Filter by agent (another requires Admin)" }
    ],
    auth: true,
    run: async (c) => {
      const id = str(c, "agent") ? await agentId(c, str(c, "agent")) : void 0;
      const answer = await c.call(
        "GET",
        id ? `/v1/agents/${encodeURIComponent(id)}/keys` : "/v1/keys"
      );
      show(
        c,
        answer,
        () => table(
          answer.apiKeys.map((k) => [
            k.id,
            k.name ?? "",
            k.agentId,
            `${k.prefix}\u2026`,
            k.scopes.join(" "),
            when(k.createdAt),
            k.revokedAt ? "revoked" : k.lastUsedAt ? `used ${when(k.lastUsedAt)}` : "never used"
          ]),
          ["ID", "NAME", "AGENT", "PREFIX", "SCOPES", "CREATED", "STATE"]
        )
      );
    }
  },
  {
    path: ["keys", "rotate"],
    summary: "Admin: replace the calling key. With --agent (another agent) it adds a key for that agent",
    example: "agenticid keys rotate   (or: agenticid keys rotate --agent billing-bot --yes)",
    positionals: [],
    flags: [
      YES,
      {
        name: "agent",
        type: "string",
        description: "Issue a key for another agent (needs Admin; its other keys keep working); default is your own agent"
      }
    ],
    auth: true,
    run: async (c) => {
      const me = (await c.call("GET", "/v1/me")).agent;
      const target = str(c, "agent") ? await agentId(c, str(c, "agent")) : me.id;
      const own = target === me.id;
      confirmed(
        c,
        own ? "Rotating a key (the current one stops working)" : "Issuing a key for another agent (it is shown once)"
      );
      const answer = await c.call(
        "POST",
        `/v1/agents/${encodeURIComponent(target)}/keys`
      );
      let saved = false;
      if (c.keySource === "agent" || c.keySource === "main") {
        const config = await readConfig(c.io);
        const workspace = config.workspaces[c.workspace];
        if (workspace && own) {
          if (c.keySource === "agent" && workspace.agents?.[c.agent]) {
            workspace.agents[c.agent].api_key = answer.key;
          } else workspace.main_key = answer.key;
          saved = true;
        } else if (workspace && !workspace.agents?.[target]) {
          workspace.agents = { ...workspace.agents, [target]: { api_key: answer.key } };
          saved = true;
        }
        if (saved) await writeConfig(c.io, config);
      }
      const data = saved ? { apiKey: answer.apiKey, saved: true } : answer;
      show(
        c,
        data,
        () => saved ? `New key ${answer.apiKey.prefix}\u2026 saved to workspace ${c.workspace}${own ? "" : `, agent ${target}`}
` : `New key (shown once): ${answer.key}
`
      );
    }
  },
  {
    path: ["keys", "revoke"],
    summary: "Revoke a key for good",
    example: "agenticid keys revoke key_abc123 --yes",
    positionals: [{ name: "id", description: "Key id (see `keys list`)", required: true }],
    flags: [YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Revoking a key");
      const answer = await c.call("DELETE", `/v1/keys/${enc(c, 0)}`);
      show(c, answer, () => `Revoked ${answer.apiKey.id}
`);
    }
  },
  {
    path: ["mcp", "config"],
    summary: "Print how to connect an agent to its inbox over MCP",
    example: "agenticid mcp config --format claude-code",
    positionals: [],
    flags: [
      {
        name: "format",
        type: "string",
        description: "openbot, claude-code or json (default: all)"
      },
      {
        name: "with-key",
        type: "boolean",
        description: "Put your saved key in the snippet instead of a placeholder"
      }
    ],
    run: async (c) => mcpConfig(c)
  },
  {
    path: ["commands"],
    summary: "Print every command, flag and example as JSON",
    example: "agenticid commands | jq '.commands[].name'",
    positionals: [],
    flags: [],
    run: async (c) => c.io.out(pretty(commandTree(c.version)))
  },
  {
    path: ["version"],
    summary: "Print the version",
    example: "agenticid version",
    positionals: [],
    flags: [],
    run: async (c) => show(c, { version: c.version }, () => `agenticid ${c.version}
`)
  }
];
var commands = [
  ...configCommands,
  ...workspaceCommands,
  ...base.filter(
    (c) => c.path[0] !== "keys" && c.path[0] !== "mcp" && c.path[0] !== "commands" && c.path[0] !== "version"
  ),
  ...profileCommands,
  ...teamCommands,
  ...planningCommands,
  ...itemCommands,
  ...searchCommands,
  ...driveCommands,
  ...databasesCommands,
  ...reposCommands,
  ...base.filter((c) => ["keys", "mcp", "commands", "version"].includes(c.path[0]))
];
function canTarget(path) {
  const group = path[0];
  const action = path.at(-1);
  return ["drive", "databases", "repos", "items", "search", "mail"].includes(group) && [
    "list",
    "get",
    "connect",
    "activity",
    "timeline",
    "overview",
    "usage",
    "candidates",
    "ls",
    "info",
    "download",
    "resolve",
    "search",
    "read",
    "thread",
    "threads",
    "attachment"
  ].includes(action);
}
for (const cmd of commands) {
  if (canTarget(cmd.path)) {
    cmd.flags = [
      ...cmd.flags,
      {
        name: "agent",
        type: "string",
        description: "Read for agent id or slug (Admin for another agent)"
      }
    ];
  }
}
function commandTree(version) {
  return {
    name: "agenticid",
    version,
    summary: "Email and identity for AI agents",
    exitCodes: { 0: "ok", 1: "usage", 2: "sign-in needed", 3: "API refused", 4: "network" },
    commands: commands.map((cmd) => ({
      name: cmd.path.join(" "),
      summary: cmd.summary,
      example: cmd.example,
      arguments: cmd.positionals.map((p) => ({
        name: p.name,
        description: p.description,
        required: Boolean(p.required)
      })),
      flags: cmd.flags.map((f) => ({ name: f.name, type: f.type, description: f.description })),
      needsSignIn: Boolean(cmd.auth)
    }))
  };
}

// cli/src/main.ts
var VERSION = "1.0.1";
var FOOTER = `Output is JSON when piped or with --json. Errors are JSON on stderr: {"error":{"code","message"}}.
Exit codes: 0 ok, 1 usage, 2 sign-in needed, 3 the API refused, 4 network.
Sign in once with \`agenticid login --workspace <workspace> --agent <agent-id>\` (keys live in ~/.agenticid/config.yaml), or set AGENTICID_API_KEY. Machine-readable help: \`agenticid commands\`.`;
var groups = [
  "console",
  "config",
  "mail",
  "agents",
  "keys",
  "mcp",
  "teams",
  "drive",
  "databases",
  "repos"
];
function flagLine(name, type, description, short) {
  const left = `${short ? `-${short}, ` : "    "}--${name}${type === "boolean" ? "" : type === "list" ? " <a,b>" : type === "repeat" ? " <text>\u2026" : type === "number" ? " <n>" : " <text>"}`;
  return `  ${left.padEnd(30)}${description}`;
}
function topHelp() {
  const width = Math.max(...commands.map((c) => c.path.join(" ").length));
  const lines6 = commands.map((c) => `  ${c.path.join(" ").padEnd(width + 2)}${c.summary}`);
  return `agenticid ${VERSION}: email for AI agents

Usage: agenticid <command> [arguments] [flags]

Commands:
${lines6.join("\n")}

Run \`agenticid help <command>\` for the flags and an example.

${FOOTER}
`;
}
function commandHelp(cmd) {
  const args = cmd.positionals.map((p) => p.required ? `<${p.name}>` : `[${p.name}]`).join(" ");
  const flags = [...cmd.flags, ...globalFlags(cmd.flags)];
  const argLines = cmd.positionals.map((p) => `  ${`<${p.name}>`.padEnd(30)}${p.description}`);
  return `agenticid ${cmd.path.join(" ")}: ${cmd.summary}

Usage: agenticid ${cmd.path.join(" ")}${args ? ` ${args}` : ""} [flags]
${argLines.length > 0 ? `
Arguments:
${argLines.join("\n")}
` : ""}
Flags:
${flags.map((f) => flagLine(f.name, f.type, f.description, f.short)).join("\n")}

Example:
  ${cmd.example.split("\n").join("\n  ")}
`;
}
function groupHelp(group) {
  const members = commands.filter((c) => c.path[0] === group);
  const width = Math.max(...members.map((c) => c.path.join(" ").length));
  return `agenticid ${group}

${members.map((c) => `  ${c.path.join(" ").padEnd(width + 2)}${c.summary}`).join("\n")}

Run \`agenticid help ${group} <command>\` for details.
`;
}
var findCommand = (words) => {
  for (const len of [3, 2, 1]) {
    const cmd = commands.find(
      (c) => c.path.length === len && c.path.every((w, i) => w === words[i])
    );
    if (cmd) return { cmd, rest: words.slice(len) };
  }
  return { rest: words };
};
function isLocal(url) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}
function stripSlash(url) {
  return url.replace(/\/+$/, "");
}
async function run(argv, io2) {
  const emit = (error) => io2.err(`${JSON.stringify({ error })}
`);
  try {
    const wantsHelp = argv.includes("--help") || argv.includes("-h");
    const words = (argv[0] === "help" ? argv.slice(1) : argv).filter(
      (w) => w !== "--help" && w !== "-h"
    );
    if (words.length === 0) {
      io2.out(topHelp());
      return EXIT.ok;
    }
    const { cmd, rest } = findCommand(words);
    if (!cmd) {
      const group = words[0];
      if (groups.includes(group) && (words.length === 1 || wantsHelp)) {
        io2.out(groupHelp(group));
        return EXIT.ok;
      }
      throw new CliError(
        "usage",
        `Unknown command "${words.filter((w) => !w.startsWith("-")).slice(0, 2).join(" ")}". Run \`agenticid help\``,
        EXIT.usage
      );
    }
    if (argv[0] === "help" || wantsHelp) {
      io2.out(commandHelp(cmd));
      return EXIT.ok;
    }
    const parsed = parseArgs(rest, [...cmd.flags, ...globalFlags(cmd.flags)]);
    const required = cmd.positionals.filter((p) => p.required).length;
    if (parsed.positionals.length < required) {
      const missing = cmd.positionals[parsed.positionals.length];
      throw new CliError(
        "usage",
        `Missing <${missing.name}>. Run \`agenticid help ${cmd.path.join(" ")}\``,
        EXIT.usage
      );
    }
    if (parsed.positionals.length > cmd.positionals.length) {
      throw new CliError(
        "usage",
        `Unexpected argument "${parsed.positionals[cmd.positionals.length]}"`,
        EXIT.usage
      );
    }
    const config = await readConfig(io2);
    const envKey = io2.env.AGENTICID_API_KEY?.trim();
    const blank = (v) => typeof v === "string" && v.trim() ? v.trim() : void 0;
    const own = (name) => cmd.flags.some((f) => f.name === name);
    const targetGiven = own("agent") && blank(parsed.flags.agent) !== void 0;
    const explicitWorkspace = (own("workspace") ? void 0 : blank(parsed.flags.workspace)) ?? blank(parsed.flags.profile) ?? blank(io2.env.AGENTICID_WORKSPACE) ?? blank(io2.env.AGENTICID_PROFILE);
    const explicitAgent = (own("agent") ? void 0 : blank(parsed.flags.agent)) ?? blank(io2.env.AGENTICID_AGENT);
    const select = !envKey && (cmd.auth || cmd.path[0] === "mcp" || cmd.path[0] === "logout" && !parsed.flags.all);
    const folder = select && !explicitWorkspace && !explicitAgent ? await folderSelection(io2) : void 0;
    const workspace = explicitWorkspace ?? folder?.workspace ?? config.default_workspace ?? DEFAULT_WORKSPACE;
    const saved = config.workspaces[workspace];
    if (folder?.workspace && !saved) {
      throw new CliError(
        "missing_workspace",
        "No saved workspace for .agenticid. Run agenticid login --workspace <name>",
        EXIT.signIn
      );
    }
    const pickedAgent = explicitAgent ?? folder?.agent;
    const agentKey = (id) => id ? saved?.agents?.[id]?.api_key : void 0;
    let key = null;
    let keySource = null;
    let agent2 = null;
    if (envKey) {
      [key, keySource] = [envKey, "env"];
    } else if (targetGiven && saved?.main_key) {
      [key, keySource] = [saved.main_key, "main"];
    } else if (pickedAgent) {
      if (!agentKey(pickedAgent) && cmd.auth) {
        throw new CliError(
          "missing_agent",
          `No saved key for agent ${pickedAgent} in workspace ${workspace}. Run agenticid login --workspace ${workspace} --agent ${pickedAgent}`,
          EXIT.signIn
        );
      }
      [key, keySource, agent2] = [
        agentKey(pickedAgent) ?? null,
        agentKey(pickedAgent) ? "agent" : null,
        pickedAgent
      ];
    } else if (agentKey(saved?.default_agent)) {
      [key, keySource, agent2] = [agentKey(saved?.default_agent), "agent", saved.default_agent];
    } else if (saved?.main_key) {
      [key, keySource] = [saved.main_key, "main"];
    }
    const apiUrl = stripSlash(
      parsed.flags["api-url"] ?? io2.env.AGENTICID_API_URL ?? saved?.api_url ?? DEFAULT_API_URL
    );
    let url;
    try {
      url = new URL(apiUrl);
    } catch {
      throw new CliError("usage", `"${apiUrl}" is not a web address`, EXIT.usage);
    }
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal(url))) {
      throw new CliError(
        "usage",
        "The API address must start with https:// (a key is never sent unencrypted)",
        EXIT.usage
      );
    }
    const fail = (code, message, exit) => {
      throw new CliError(code, message, exit);
    };
    const call = async (method, path, body, keyOverride, raw, extra) => {
      const useKey = extra?.anonymous ? null : keyOverride ?? key;
      if (!useKey && !extra?.anonymous) {
        fail(
          "not_signed_in",
          "Not signed in. Run `agenticid login --workspace <workspace> --agent <agent-id>` (or `--main`), or set AGENTICID_API_KEY",
          EXIT.signIn
        );
      }
      const target = parsed.flags.agent;
      if (canTarget(cmd.path) && method === "GET" && typeof target === "string" && !path.startsWith("/v1/agents")) {
        path += `${path.includes("?") ? "&" : "?"}agent=${encodeURIComponent(target)}`;
      }
      let response;
      try {
        response = await io2.fetch(`${apiUrl}${path}`, {
          method,
          headers: {
            ...useKey ? { authorization: `Bearer ${useKey}` } : {},
            "user-agent": `agenticid-cli/${VERSION}`,
            accept: raw ? "*/*" : "application/json",
            ...body === void 0 ? {} : { "content-type": "application/json" },
            ...extra?.bytes ? { "content-type": "application/octet-stream" } : {},
            ...extra?.headers
          },
          ...body === void 0 ? {} : { body: JSON.stringify(body) },
          ...extra?.bytes ? { body: extra.bytes } : {},
          signal: AbortSignal.timeout(3e4)
        });
      } catch (error) {
        throw new CliError(
          "network",
          isTimeout(error) ? `No answer from ${apiUrl} within 30 seconds` : `Cannot reach ${apiUrl}`,
          EXIT.network
        );
      }
      if (!response.ok) {
        throw await apiRefusal(response);
      }
      if (raw) return new Uint8Array(await response.arrayBuffer());
      return response.json();
    };
    const ctx = {
      io: io2,
      parsed,
      json: parsed.flags.json === true || !io2.tty,
      workspace,
      agent: agent2,
      chosenAgent: pickedAgent ?? null,
      apiUrl,
      key,
      keySource,
      version: VERSION,
      call,
      fail
    };
    if (cmd.auth && !key) {
      fail(
        "not_signed_in",
        "Not signed in. Run `agenticid login --workspace <workspace> --agent <agent-id>` (or `--main`), or set AGENTICID_API_KEY",
        EXIT.signIn
      );
    }
    await cmd.run(ctx);
    return EXIT.ok;
  } catch (error) {
    if (error instanceof CliError) {
      if (error.cooldown) {
        io2.err(
          JSON.stringify({
            error: { code: error.code, message: error.message },
            ...error.cooldown
          }) + "\n"
        );
      } else emit({ code: error.code, message: error.message });
      return error.exit;
    }
    emit({
      code: "internal",
      message: error instanceof Error ? error.message : "Something went wrong"
    });
    return EXIT.usage;
  }
}

// cli/src/bin.ts
async function readAll(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
function secret(label) {
  if (!process.stdin.isTTY) return Promise.resolve(null);
  return new Promise((resolve) => {
    process.stderr.write(label);
    const rl = createInterface({ input: process.stdin, terminal: true });
    const out = rl;
    out._writeToOutput = () => {
    };
    rl.question("", (answer) => {
      rl.close();
      process.stderr.write("\n");
      resolve(answer);
    });
  });
}
var configDir = process.env.AGENTICID_HOME || join(homedir(), ".agenticid");
var legacyConfigFile = join(
  process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
  "agenticid",
  "config.json"
);
var io = {
  env: process.env,
  tty: Boolean(process.stdout.isTTY),
  stdin: () => readAll(process.stdin),
  secret,
  out: (text) => void process.stdout.write(text),
  bytes: (data) => void process.stdout.write(data),
  err: (text) => void process.stderr.write(text),
  fetch,
  configDir,
  legacyConfigFile,
  async folderFile() {
    const handle = await open(
      ".agenticid",
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
    ).catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return void 0;
    });
    if (!handle) return;
    try {
      const stat = await handle.stat();
      if (stat.isDirectory()) return;
      if (!stat.isFile() || stat.size > 4096) throw new Error();
      return await handle.readFile();
    } finally {
      await handle.close();
    }
  },
  readFile: async (path) => new Uint8Array(await readFile(path)),
  writeFile: async (path, data) => {
    const private_ = path.startsWith(configDir);
    await mkdir(dirname(path), { recursive: true, ...private_ ? { mode: 448 } : {} });
    await writeFile(path, data, private_ ? { mode: 384 } : {});
    if (private_) {
      await chmod(path, 384);
      await chmod(dirname(path), 448);
    }
  }
};
process.exitCode = await run(process.argv.slice(2), io);
