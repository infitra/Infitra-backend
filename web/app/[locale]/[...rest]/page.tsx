import { notFound } from "next/navigation";

/**
 * Any address no page answers. Without this, an unknown address would fall
 * outside app/[locale] and get a bare 404 with no layout. Here it is a 404
 * inside the site's own frame, as it always was.
 */
export default function UnknownAddress() {
  notFound();
}
