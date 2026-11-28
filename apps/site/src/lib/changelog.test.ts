import { test } from "node:test";
import assert from "node:assert/strict";
import { stripUnreleased } from "./changelog";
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
