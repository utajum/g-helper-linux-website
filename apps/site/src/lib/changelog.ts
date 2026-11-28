// The app CHANGELOG.md, rendered for the landing page modal.
import { createMarkdownProcessor } from "@astrojs/markdown-remark";

const CHANGELOG_URL = "https://raw.githubusercontent.com/utajum/g-helper-linux/master/CHANGELOG.md";

/** Drops the "# Changelog" title and the "## [Unreleased]" section. */
export function stripUnreleased(md: string): string {
  const out: string[] = [];
  let skipping = false;
  for (const line of md.split("\n")) {
    if (/^#\s+/.test(line)) continue;
    if (/^##\s+\[Unreleased\]/i.test(line)) {
      skipping = true;
      continue;
    }
    if (skipping) {
      if (/^##\s+/.test(line)) skipping = false;
      else continue;
    }
    out.push(line);
  }
  return out.join("\n").trim();
}

/** Returns "" when the fetch fails; the version box then opens no modal. */
export async function fetchChangelogHtml(fetchFn: typeof fetch = fetch): Promise<string> {
  try {
    const res = await fetchFn(CHANGELOG_URL, { headers: { "User-Agent": "g-helper-linux-site" } });
    if (!res.ok) return "";
    // syntaxHighlight off keeps plain <pre><code>; raw <img> passes through;
    // smartypants off keeps '-' literal.
    const processor = await createMarkdownProcessor({ gfm: true, smartypants: false, syntaxHighlight: false });
    const { code } = await processor.render(stripUnreleased(await res.text()));
    return code;
  } catch {
    return "";
  }
}
