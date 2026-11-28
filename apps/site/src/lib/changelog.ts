// The app CHANGELOG.md, rendered for the landing page modal.
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { fromHtml } from "hast-util-from-html";
import { sanitize } from "hast-util-sanitize";
import { toHtml } from "hast-util-to-html";
import { fromMarkdown } from "mdast-util-from-markdown";

export const CHANGELOG_URL = "https://raw.githubusercontent.com/utajum/g-helper-linux/master/CHANGELOG.md";

type MdNode = {
  type: string;
  url?: string;
  value?: string;
  children?: MdNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

// Browsers ignore spaces and control characters in the scheme.
const isSafeUrl = (url: string) => {
  const u = url.replace(/[\x00-\x20\x7f]/g, "");
  return !/^[a-z][a-z0-9+.-]*:/i.test(u) || /^(https?|mailto):/i.test(u);
};

function sanitizeOnce(md: string): string {
  const edits: [number, number, string][] = [];
  const walk = (node: MdNode) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start !== undefined && end !== undefined) {
      if (node.type === "html") {
        edits.push([start, end, toHtml(sanitize(fromHtml(node.value ?? "", { fragment: true })))]);
        return;
      }
      if (["link", "image", "definition"].includes(node.type) && !isSafeUrl(node.url ?? "")) {
        edits.push([start, end, ""]);
        return;
      }
    }
    node.children?.forEach(walk);
  };
  walk(fromMarkdown(md) as MdNode);
  let out = md;
  for (const [start, end, text] of edits.reverse())
    out = out.slice(0, start) + text + out.slice(end);
  return out;
}

/** Keeps raw HTML to the GitHub-safe subset and drops links with script URLs. */
export function sanitizeMarkdown(md: string): string {
  // Repeat: removing a tag can turn its inner text into new Markdown.
  for (let i = 0; i < 5; i++) {
    const next = sanitizeOnce(md);
    if (next === md) return md;
    md = next;
  }
  return "";
}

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
    const { code } = await processor.render(sanitizeMarkdown(stripUnreleased(await res.text())));
    // The modal is hidden; lazy images load only when it opens.
    return code.replaceAll("<img ", '<img loading="lazy" ');
  } catch {
    return "";
  }
}
