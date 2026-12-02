import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeReleases, fetchReleaseStats } from "./release-stats";

const releases = [
  {
    tag_name: "v1.0.2",
    created_at: "2026-11-02T00:00:00Z",
    assets: [
      { name: "ghelper", download_count: 30 },
      { name: "GHelper-x86_64.AppImage", download_count: 10 },
      { name: "libSkiaSharp.so", download_count: 999 },
    ],
  },
  {
    tag_name: "v1.0.1",
    created_at: "2026-11-01T00:00:00Z",
    assets: [{ name: "ghelper-linux", download_count: 60 }],
  },
];

test("counts only the binary and the AppImage", () => {
  const s = summarizeReleases(releases, 7);
  assert.equal(s.totalDownloads, 100);
  assert.equal(s.stars, 7);
  assert.equal(s.latestVersion, "v1.0.2");
  assert.deepEqual(s.groupedData, [
    { name: "Native Binary", count: 90, percentage: 90 },
    { name: "AppImage", count: 10, percentage: 10 },
  ]);
});

test("rows are newest first with peak and shares", () => {
  const [latest, older] = summarizeReleases(releases, 0).versionRows;
  assert.equal(latest.version, "v1.0.2");
  assert.equal(latest.isLatest, true);
  assert.equal(latest.isPeak, false);
  assert.equal(latest.widthPct, 66.7);
  assert.equal(latest.binaryPct, 75);
  assert.equal(latest.appimagePct, 25);
  assert.equal(older.isPeak, true);
  assert.equal(older.widthPct, 100);
});

test("no downloads gives no peak and no groups", () => {
  const s = summarizeReleases([{ tag_name: "v1", created_at: "2026-01-01", assets: [] }], 0);
  assert.equal(s.versionRows[0].isPeak, false);
  assert.deepEqual(s.groupedData, []);
});

test("skips pre-releases, like the beta builds", () => {
  const beta = {
    tag_name: "beta-640",
    created_at: "2026-11-03T00:00:00Z",
    prerelease: true,
    assets: [{ name: "ghelper", download_count: 5 }],
  };
  const s = summarizeReleases([beta, ...releases], 0);
  assert.equal(s.latestVersion, "v1.0.2");
  assert.equal(s.totalDownloads, 100);
  assert.deepEqual(
    s.versionRows.map((r) => r.version),
    ["v1.0.2", "v1.0.1"]
  );
});

test("returns null when GitHub fails", async () => {
  const failing = (async () => new Response("", { status: 403 })) as typeof fetch;
  assert.equal(await fetchReleaseStats(undefined, failing), null);
});
