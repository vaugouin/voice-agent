// Offline check of the interface texts, app/lang/<code>.json: every language has the keys, the
// {placeholders} of en.json; every key used in app.js and index.html exists, and every key is used;
// the English left in index.html is that of en.json.
//
// Run from the repo root:  node tools/check-ui-texts.mjs
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..", "app");
const read = (...path) => readFileSync(join(app, ...path), "utf8").replace(/\r\n/g, "\n");
const flatten = (node, prefix = "") => Object.entries(node).flatMap(([name, value]) =>
  typeof value === "string" || Array.isArray(value) ? [[prefix + name, value]] : flatten(value, `${prefix}${name}.`));
const languages = Object.fromEntries(readdirSync(join(app, "lang")).filter((file) => file.endsWith(".json"))
  .map((file) => [file.slice(0, -5), new Map(flatten(JSON.parse(read("lang", file))))]));
const en = languages.en;
const problems = [];

const placeholders = (text) => [...new Set(String(text).match(/\{\w+\}/g) || [])].sort().join(" ");
for (const [code, texts] of Object.entries(languages)) {
  for (const [key, english] of en) {
    const text = texts.get(key);
    if (text === undefined) problems.push(`${code}: ${key} is missing`);
    else if (!text.length) problems.push(`${code}: ${key} is empty`);
    else if (Array.isArray(text) !== Array.isArray(english)) problems.push(`${code}: ${key} is a list in one file only`);
    else if (placeholders(text) !== placeholders(english)) problems.push(`${code}: ${key} has ${placeholders(text) || "no placeholder"}, English has ${placeholders(english) || "none"}`);
  }
  for (const key of texts.keys()) if (!en.has(key)) problems.push(`${code}: ${key} is not in en.json`);
}

const script = read("static", "app.js");
const page = read("static", "index.html");
const sections = [...new Set([...en.keys()].map((key) => key.split(".")[0]))].join("|");
const used = new Set();
for (const [, key] of script.matchAll(new RegExp(`"((?:${sections})\\.[a-z0-9_.-]+)"`, "g"))) {
  used.add(key);
  if (!en.has(key)) problems.push(`app.js: ${key} is not in en.json`);
}
// A key built at run time, `tasks.${task}`: every key of the same shape counts as used.
for (const [, template] of script.matchAll(new RegExp("`((?:" + sections + ")\\.[a-z_.]*\\$\\{[^}]+\\}[a-z_.]*)`", "g"))) {
  const shape = new RegExp(`^${template.replaceAll(".", "\\.").replace(/\$\{[^}]+\}/, "[a-z0-9_-]+")}$`);
  for (const key of en.keys()) if (shape.test(key)) used.add(key);
}

const unescape = (text) => text.replaceAll("&amp;", "&").trim();
const same = (key, markup) => {
  used.add(key);
  if (!en.has(key)) problems.push(`index.html: ${key} is not in en.json`);
  else if (unescape(markup) !== en.get(key)) problems.push(`index.html: "${unescape(markup)}" is not the English of ${key}`);
};
for (const [, key, text] of page.matchAll(/<\w+[^<>]* data-text="([^"<]+)"[^<>]*>([^<]*)</g)) same(key, text);
for (const [tag, pairs] of page.matchAll(/<\w+[^<>]* data-text-attrs="([^"<]+)"[^<>]*>/g)) {
  for (const pair of pairs.split(" ")) {
    const [name, key] = pair.split(":");
    same(key, tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? "");
  }
}
for (const key of en.keys()) if (!used.has(key)) problems.push(`en.json: ${key} is used nowhere`);

for (const problem of problems) console.log(`FAIL ${problem}`);
console.log(`${Object.keys(languages).join(", ")}: ${en.size} texts, ${problems.length} problems`);
process.exitCode = problems.length ? 1 : 0;
