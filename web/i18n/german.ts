/**
 * Which pages exist in German, and whether Yves has released them.
 *
 * The ONE switch per phase. A page that is not listed here has no German
 * version: /de/<page> answers with a redirect to the English page, so a
 * German address never shows English text and never shows a half-translated
 * screen.
 *
 *   review    reachable by direct link only. The response carries
 *             `X-Robots-Tag: noindex, nofollow`, the page is absent from
 *             sitemap.xml and nothing points at it.
 *   released  public. Listed in the sitemap with hreflang pairs.
 *
 * `path` is the address without the /de prefix. `prefix: true` also covers
 * everything below it (for pages with ids in the address).
 */
export type GermanState = "review" | "released";

type GermanPage = { path: string; prefix?: true; state: GermanState };

const GERMAN_PAGES: readonly GermanPage[] = [];

export function germanState(path: string): GermanState | null {
  for (const page of GERMAN_PAGES) {
    if (page.path === path) return page.state;
    if (page.prefix && path.startsWith(page.path + "/")) return page.state;
  }
  return null;
}
