// Runs after `next build`: the pages that were served from the cache before
// the German work began must still be. A page drops out of this list without
// any error when something below it starts asking the server a per-request
// question (a server-side useTranslations in a shared boundary did exactly
// that to the sign-in pages once). Rendering per request is slower for the
// visitor and is what the hosting bill is made of.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const LANGUAGES = ["en", "de"];
const CACHED_PAGES = [
  "", "/apply", "/beta-access", "/forgot-password", "/founding-network", "/imprint",
  "/login", "/pilot-terms", "/privacy", "/refund-policy", "/terms",
];

const manifest = JSON.parse(readFileSync(join(root, ".next/prerender-manifest.json"), "utf8"));
const missing = LANGUAGES.flatMap((language) =>
  CACHED_PAGES.map((page) => `/${language}${page}`).filter((route) => !(route in manifest.routes)),
);

if (missing.length) {
  console.error(`Static check failed: no longer prerendered: ${missing.join(", ")}`);
  process.exit(1);
}
console.log(`Static check passed: ${LANGUAGES.length * CACHED_PAGES.length} pages are prerendered.`);
