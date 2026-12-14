// The two language checks that gate every build (`npm run build` runs this
// first; a failure stops the deploy).
//
// 1. MESSAGES. Every text exists in every language, with the same
//    placeholders. German never falls back to English: a missing German text
//    is a failed build, not an English sentence on a German page.
// 2. HARD-CODED TEXT. In the files listed in i18n/migrated.json, no
//    user-visible text may still sit in the code, and no date or number may
//    be formatted outside lib/i18n/format.ts. That module is written with
//    the first migrated file that shows a date (the workspace phase): the
//    public and sign-in pages show none.
//
// Deliberately an own script on the TypeScript parser rather than a lint
// plugin: the stock rule for this (react/jsx-no-literals) either ignores
// attributes or flags every className.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];
const fail = (where, what) => problems.push(`${where}: ${what}`);

// ── 1. Messages ──────────────────────────────────────────────────────────

const REFERENCE = "en";
const messagesDir = join(root, "messages");
const languages = readdirSync(messagesDir).filter((name) =>
  statSync(join(messagesDir, name)).isDirectory(),
);

/** { "namespace.key.path": "text" } for one language. */
function loadLanguage(language) {
  const flat = {};
  const dir = join(messagesDir, language);
  const index = readFileSync(join(dir, "index.ts"), "utf8");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const namespace = file.replace(/\.json$/, "");
    if (!index.includes(`"./${file}"`)) {
      fail(`messages/${language}/${file}`, `not imported in messages/${language}/index.ts`);
    }
    const walk = (node, path) => {
      if (typeof node === "string") flat[path] = node;
      else if (node && typeof node === "object" && !Array.isArray(node)) {
        for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
      } else fail(`messages/${language}/${file}`, `${path} is neither text nor a group`);
    };
    walk(JSON.parse(readFileSync(join(dir, file), "utf8")), namespace);
  }
  return flat;
}

/** The placeholders and rich-text tags a message uses, as a sorted list. */
function placeholders(text) {
  const names = new Set();
  for (const match of text.matchAll(/\{\s*([A-Za-z_]\w*)/g)) names.add(`{${match[1]}}`);
  for (const match of text.matchAll(/<([A-Za-z]\w*)>/g)) names.add(`<${match[1]}>`);
  return [...names].sort().join(" ");
}

// Rules for the text itself. English is checked for emptiness only: its
// wording predates this file and is not this check's to change.
const TEXT_RULES = {
  de: [
    [/[—–]/, "contains a dash (— or –); use a colon, full stop, comma or middot"],
    [/ß/, "contains ß; Swiss spelling uses ss"],
  ],
};

const reference = loadLanguage(REFERENCE);
for (const language of languages) {
  const texts = language === REFERENCE ? reference : loadLanguage(language);
  for (const [key, text] of Object.entries(texts)) {
    const where = `messages/${language} ${key}`;
    if (!text.trim()) fail(where, "is empty");
    for (const [pattern, why] of TEXT_RULES[language] ?? []) {
      if (pattern.test(text)) fail(where, why);
    }
    if (language === REFERENCE) continue;
    if (!(key in reference)) fail(where, `does not exist in ${REFERENCE}`);
    else if (placeholders(text) !== placeholders(reference[key])) {
      fail(where, `placeholders differ: "${placeholders(text)}" vs ${REFERENCE} "${placeholders(reference[key])}"`);
    }
  }
  for (const key of Object.keys(reference)) {
    if (!(key in texts)) fail(`messages/${language} ${key}`, "is missing");
  }
}

// ── 2. Hard-coded text in migrated files ─────────────────────────────────

const FORMAT_MODULE = "lib/i18n/format.ts";
// Attributes a reader sees or hears. Everything else in an attribute
// (className, href, style, type…) is code.
const TEXT_ATTRIBUTES = new Set([
  "placeholder", "title", "alt", "label", "aria-label", "aria-description",
  "aria-placeholder", "aria-roledescription", "aria-valuetext",
]);
const hasWord = (text) => /\p{L}{2,}/u.test(text);
// Outside JSX a string counts as text when it reads like a sentence start:
// a capitalised word followed by a space and another word.
const readsLikeText = (text) => /^\P{L}*\p{Lu}\p{Ll}+[,.:;!?]?\s+\p{L}/u.test(text);

function filesUnder(path) {
  const full = join(root, path);
  if (statSync(full).isFile()) return [full];
  return readdirSync(full, { recursive: true })
    .map((name) => join(full, name))
    .filter((name) => /\.tsx?$/.test(name) && statSync(name).isFile());
}

function checkFile(file) {
  const name = relative(root, file);
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const lines = source.text.split("\n");
  const report = (node, what) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    // "i18n-ok: reason" on the line or the one above marks a deliberate exception.
    if (/i18n-ok:/.test(lines[line]) || /i18n-ok:/.test(lines[line - 1] ?? "")) return;
    fail(`${name}:${line + 1}`, what);
  };
  const literalText = (node) =>
    ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
      ? node.text
      : ts.isTemplateExpression(node)
        ? [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" ")
        : null;

  const visit = (node, context) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression)) return; // "use client"
    if (ts.isJsxText(node)) {
      if (hasWord(node.text)) report(node, `text in markup: "${node.text.trim().slice(0, 60)}"`);
      return;
    }
    if (ts.isJsxAttribute(node)) {
      const attribute = node.name.getText();
      const next = TEXT_ATTRIBUTES.has(attribute) ? "text-attribute" : "code-attribute";
      if (node.initializer) visit(node.initializer, next);
      return;
    }
    if (ts.isJsxExpression(node) && context !== "text-attribute" && context !== "code-attribute") {
      if (node.expression) visit(node.expression, "markup");
      return;
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText();
      if (/\.toLocale(Date|Time)?String$/.test(callee) && name !== FORMAT_MODULE) {
        report(node, `${callee.split(".").pop()}(): format through ${FORMAT_MODULE}`);
      }
      // Logs and thrown errors are for developers, translation calls carry keys.
      if (/^console\.|^t$|^t\.|Translations$|^revalidatePath$|^redirect$/.test(callee)) return;
    }
    if (ts.isNewExpression(node) && node.expression.getText() === "Error") return;
    if (ts.isPropertyAccessExpression(node) && node.expression.getText() === "Intl" && name !== FORMAT_MODULE) {
      report(node, `Intl.${node.name.getText()}: format through ${FORMAT_MODULE}`);
    }
    const text = literalText(node);
    if (text !== null) {
      if (context === "code-attribute") return;
      const isText = context === "markup" || context === "text-attribute" ? hasWord(text) : readsLikeText(text);
      if (isText) report(node, `text in code: "${text.trim().slice(0, 60)}"`);
      if (!ts.isTemplateExpression(node)) return;
    }
    ts.forEachChild(node, (child) => visit(child, context));
  };
  visit(source, "code");
}

const migrated = JSON.parse(readFileSync(join(root, "i18n/migrated.json"), "utf8"));
for (const path of migrated) filesUnder(path).forEach(checkFile);

// ── Result ───────────────────────────────────────────────────────────────

if (problems.length) {
  console.error(`i18n check failed (${problems.length}):\n` + problems.map((p) => `  ${p}`).join("\n"));
  process.exit(1);
}
console.log(
  `i18n check passed: ${Object.keys(reference).length} texts in ${languages.length} languages, ` +
    `${migrated.length} migrated paths free of hard-coded text.`,
);
