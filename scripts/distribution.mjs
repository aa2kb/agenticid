// A second gate after the stock file hash check. New vendor items need a rights review.
import { readFileSync } from "node:fs";
const entries = JSON.parse(readFileSync("ui-registry.json","utf8"));
const approved = new Set(JSON.parse(readFileSync("distribution.json","utf8")));
for (const [name, item] of Object.entries(entries)) {
  if (!approved.has(name + "@" + item.revision)) throw Error("Review distribution rights for " + name);
  for (const path of Object.keys(item.files)) {
    if (!/^(src\/components\/(ui|reui|icons)\/|src\/styles\.css$|src\/hooks\/use-mobile\.ts$|src\/lib\/utils\.ts$)/.test(path)) throw Error("Unapproved vendor path " + path);
  }
}
