import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchChangelogHtml, sanitizeMarkdown, stripUnreleased } from "./changelog";
import { formatNumber } from "./format";

test("drops the title and the Unreleased section", () => {
  const md = "# Changelog\n\n## [Unreleased]\n\n### Added\n\n## v1.0.2 (2026-11-27)\n\n- Fix\n";
  assert.equal(stripUnreleased(md), "## v1.0.2 (2026-11-27)\n\n- Fix");
});

test("keeps everything without an Unreleased section", () => {
  assert.equal(stripUnreleased("## v1\n- a\n## v0\n- b"), "## v1\n- a\n## v0\n- b");
});

test("formatNumber", () => {
  assert.equal(formatNumber(999), "999");
  assert.equal(formatNumber(18500), "18.5k");
  assert.equal(formatNumber(2000), "2k");
  assert.equal(formatNumber(1_500_000), "1.5M");
});

test("sanitizeMarkdown keeps safe HTML and drops script", () => {
  const img = '<img width="10" height="20" alt="a" src="https://x.test/a.png" />';
  assert.match(sanitizeMarkdown(img), /^<img [^>]*src="https:\/\/x.test\/a.png"/);
  assert.equal(sanitizeMarkdown("a <script>alert(1)</script> b"), "a alert(1) b");
  assert.equal(sanitizeMarkdown("<script>\nalert(1)\n</script>"), "");
  assert.equal(sanitizeMarkdown('<img src="x" onerror="alert(1)">'), '<img src="x">');
  assert.equal(sanitizeMarkdown("`<script>` stays"), "`<script>` stays");
});

test("sanitizeMarkdown drops script links", () => {
  assert.equal(sanitizeMarkdown("[a](javascript:alert(1)) b"), " b");
  assert.equal(sanitizeMarkdown("[a](<java\tscript:x>)"), "");
  assert.equal(sanitizeMarkdown("[a](https://x.test) [b](#c)"), "[a](https://x.test) [b](#c)");
  assert.equal(
    sanitizeMarkdown("<custom>\n[a](javascript:x)\n</custom>").includes("javascript"),
    false
  );
});

test("fetchChangelogHtml makes images lazy", async () => {
  const md = '## v1\n\n![a](https://x.test/a.png)\n\n<img src="https://x.test/b.png">\n';
  const html = await fetchChangelogHtml(async () => new Response(md));
  assert.equal(html.match(/<img loading="lazy" /g)?.length, 2);
});
