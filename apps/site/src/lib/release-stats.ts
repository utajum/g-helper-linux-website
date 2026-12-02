// Download and star stats from the GitHub API, for the landing page.

export interface FormatGroup {
  name: string;
  count: number;
  percentage: number;
}

export interface VersionRow {
  version: string;
  total: number;
  binary: number;
  appimage: number;
  isLatest: boolean;
  isPeak: boolean;
  /** % of peak total, drives bar fill width */
  widthPct: number;
  /** binary share within fill (0..100, sums with appimagePct to 100) */
  binaryPct: number;
  /** appimage share within fill */
  appimagePct: number;
}

export interface ReleaseStats {
  totalDownloads: number;
  latestVersion: string | null;
  stars: number;
  groupedData: FormatGroup[];
  versionRows: VersionRow[];
}

interface Release {
  tag_name: string;
  created_at: string;
  prerelease?: boolean;
  draft?: boolean;
  assets?: { name: string; download_count: number }[];
}

// Only the binary (old and new name) and the AppImage count as installs.
// Bundled libraries and rules would inflate the numbers ~3x.
const BINARY_NAMES = new Set(["ghelper", "ghelper-linux"]);
const APPIMAGE_NAME = "GHelper-x86_64.AppImage";

const round1 = (n: number) => Math.round(n * 1000) / 10;

export function summarizeReleases(allReleases: Release[], stars: number): ReleaseStats {
  // Beta builds are pre-releases with their own asset names: not the latest version
  const releases = allReleases.filter((r) => !r.prerelease && !r.draft);
  let totalDownloads = 0;
  let binaryTotal = 0;
  let appimageTotal = 0;
  const byTag = new Map<string, { version: string; createdAt: number; binary: number; appimage: number }>();

  for (const release of releases) {
    const row = byTag.get(release.tag_name) ?? {
      version: release.tag_name,
      createdAt: new Date(release.created_at).getTime(),
      binary: 0,
      appimage: 0,
    };
    byTag.set(release.tag_name, row);
    for (const asset of release.assets ?? []) {
      const count = Number(asset.download_count) || 0;
      if (BINARY_NAMES.has(asset.name)) {
        row.binary += count;
        binaryTotal += count;
        totalDownloads += count;
      } else if (asset.name === APPIMAGE_NAME) {
        row.appimage += count;
        appimageTotal += count;
        totalDownloads += count;
      }
    }
  }

  const sorted = [...byTag.values()].sort((a, b) => b.createdAt - a.createdAt);
  const peakTotal = Math.max(0, ...sorted.map((r) => r.binary + r.appimage));
  const peakSafe = peakTotal || 1;

  const versionRows = sorted.map((r, idx) => {
    const total = r.binary + r.appimage;
    const totalSafe = total || 1;
    return {
      version: r.version,
      total,
      binary: r.binary,
      appimage: r.appimage,
      isLatest: idx === 0,
      isPeak: peakTotal > 0 && total === peakTotal,
      widthPct: round1(total / peakSafe),
      binaryPct: round1(r.binary / totalSafe),
      appimagePct: round1(r.appimage / totalSafe),
    };
  });

  const percent = (n: number) => (totalDownloads > 0 ? Math.round((n / totalDownloads) * 100) : 0);
  const groupedData = [
    { name: "Native Binary", count: binaryTotal },
    { name: "AppImage", count: appimageTotal },
  ]
    .filter((g) => g.count)
    .map((g) => ({ ...g, percentage: percent(g.count) }));

  return {
    totalDownloads,
    latestVersion: releases.length > 0 ? releases[0].tag_name : null,
    stars,
    groupedData,
    versionRows,
  };
}

/** Returns null when GitHub is down or rate limited. */
export async function fetchReleaseStats(
  token?: string,
  fetchFn: typeof fetch = fetch,
): Promise<ReleaseStats | null> {
  const headers: Record<string, string> = { Accept: "application/vnd.github.v3+json" };
  if (token) headers.Authorization = `token ${token}`;
  try {
    const [releasesRes, repoRes] = await Promise.all([
      // per_page=100 (GitHub max) gets the full release history in one request
      fetchFn("https://api.github.com/repos/utajum/g-helper-linux/releases?per_page=100", { headers }),
      fetchFn("https://api.github.com/repos/utajum/g-helper-linux", { headers }),
    ]);
    if (!releasesRes.ok || !repoRes.ok) return null;
    const releases = (await releasesRes.json()) as Release[];
    const repo = (await repoRes.json()) as { stargazers_count: number };
    return summarizeReleases(releases, repo.stargazers_count);
  } catch {
    return null;
  }
}
