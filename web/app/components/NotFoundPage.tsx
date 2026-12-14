"use client";

import { useTranslations } from "next-intl";

/**
 * The 404 page: Next's built-in 404, reproduced mark for mark, with its one
 * sentence taken from the message files.
 *
 * It is wired up in three not-found.tsx files: app/[locale], and the (app)
 * and (auth) groups below it. Next only supplies its default 404 at the very
 * top of the app and in top-level groups. Before pages moved under
 * app/[locale] those were exactly these three places, so a missing
 * experience kept the app frame and its legal footer, and an unknown address
 * kept the site's <html> and fonts. One level deeper, Next supplies nothing,
 * and a 404 would replace the language layout itself, <html> and <body>
 * included. These three files put the boundaries back where they were.
 *
 * A Client Component on purpose. Next renders the 404 of a folder into every
 * page below it ahead of time. As a Server Component it asked the server for
 * the language, which turned the cached sign-in pages (/login, /beta-access,
 * /forgot-password) into pages rendered on every request. Here the text
 * comes from the provider in app/[locale]/layout.tsx and nothing is asked.
 */
export function NotFoundPage() {
  const t = useTranslations("error");
  const message = t("notFound");

  return (
    <>
      <title>{`404: ${message}`}</title>
      <div
        style={{
          fontFamily:
            'system-ui,"Segoe UI",Roboto,Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji"',
          height: "100vh",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div>
          <style
            dangerouslySetInnerHTML={{
              __html:
                "body{color:#000;background:#fff;margin:0}.next-error-h1{border-right:1px solid rgba(0,0,0,.3)}@media (prefers-color-scheme:dark){body{color:#fff;background:#000}.next-error-h1{border-right:1px solid rgba(255,255,255,.3)}}",
            }}
          />
          <h1
            className="next-error-h1"
            style={{
              display: "inline-block",
              margin: "0 20px 0 0",
              padding: "0 23px 0 0",
              fontSize: 24,
              fontWeight: 500,
              verticalAlign: "top",
              lineHeight: "49px",
            }}
          >
            404
          </h1>
          <div style={{ display: "inline-block" }}>
            <h2 style={{ fontSize: 14, fontWeight: 400, lineHeight: "49px", margin: 0 }}>
              {message}
            </h2>
          </div>
        </div>
      </div>
    </>
  );
}
