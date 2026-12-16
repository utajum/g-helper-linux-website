// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import netlify from "@astrojs/netlify";
import starlight from "@astrojs/starlight";
import starlightLinksValidator from "starlight-links-validator";
import starlightSiteGraph from "starlight-site-graph";
import starlightCopyButton from "starlight-copy-button";
import starlightLlmsTxt from "starlight-llms-txt";
import starlightImageZoom from "starlight-image-zoom";
import starlightHeadingBadges from "starlight-heading-badges";
import starlightKbd from "starlight-kbd";
import starlightScrollToTop from "starlight-scroll-to-top";
import starlightChangelogs, { makeChangelogsSidebarLinks } from "starlight-changelogs";
import seoEnforcer from "astro-seo-enforcer";

// Netlify previews use their own URL, so their og images and links resolve.
const SITE =
  process.env.CONTEXT !== "production" && process.env.DEPLOY_PRIME_URL
    ? process.env.DEPLOY_PRIME_URL
    : "https://g-helper-linux.elevatech.xyz";

// Single Astro project rooted at apps/site/.
//   /            -> SSR landing (Astro page, fetches GitHub stats at request time)
//   /docs/*      -> Starlight static pages (prerendered automatically)
//
// We deliberately do NOT set Astro's `base` here. The /docs/ URL prefix comes
// from the file layout: every Starlight page lives under
// src/content/docs/docs/, which Starlight maps to /docs/<slug>/.

export default defineConfig({
  site: SITE,
  output: "server",
  trailingSlash: "ignore",

  integrations: [
    sitemap({
      // Skip llms-txt and the Netlify dev-only routes; they are not real
      // HTML pages and would clutter the sitemap.
      filter(page) {
        const path = new URL(page).pathname;
        if (path.startsWith("/_llms-txt/")) return false;
        if (path.endsWith(".txt")) return false;
        return true;
      },
    }),

    starlight({
      title: "G-Helper for Linux",
      description:
        "Lightweight Armoury Crate alternative for ASUS laptops on Linux, also for Lenovo and others. Fan curves, GPU switching, RGB, battery care, in one native binary.",
      logo: {
        light: "./src/assets/logo-light.svg",
        dark: "./src/assets/logo-dark.svg",
        replacesTitle: true,
      },
      favicon: "/favicon.ico",
      lastUpdated: true,
      editLink: {
        baseUrl: "https://github.com/utajum/g-helper-linux-website/edit/master/apps/site/",
      },
      customCss: ["./src/styles/theme.css", "./src/styles/fonts.css"],
      components: {
        SocialIcons: "./src/components/overrides/SocialIcons.astro",
        Head: "./src/components/overrides/Head.astro",
      },
      head: [
        { tag: "meta", attrs: { name: "theme-color", content: "#111111" } },
      ],
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/utajum/g-helper-linux",
        },
      ],
      expressiveCode: {
        themes: ["github-dark-default", "github-light-default"],
        styleOverrides: {
          borderRadius: "8px",
          codeFontFamily:
            "'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'SF Mono', Consolas, monospace",
        },
      },

      plugins: [
        starlightCopyButton(),
        starlightImageZoom(),
        starlightHeadingBadges(),
        // Linux only: one keyboard type, no picker.
        starlightKbd({ globalPicker: false, types: [{ id: "linux", label: "Linux", default: true }] }),
        starlightScrollToTop(),
        starlightChangelogs(),

        starlightLlmsTxt({
          details: [
            "G-Helper for Linux is a small, single-binary control tool for ASUS laptops on Linux.",
            "Lenovo IdeaPad, Legion, LOQ and Yoga laptops and laptops of other brands are supported too, through the standard Linux interfaces.",
            "It is a Linux port of the original Windows G-Helper by seerge, written in C# with Avalonia UI.",
            "It has performance modes, fan curves, GPU mode switching (Eco and Standard, plus Optimized with the eBPF backend or Ultimate with the ASUS MUX),",
            "CPU and GPU power limits, keyboard lighting, refresh rate, MiniLED, battery charge limit, a virtual microphone and mouse settings.",
            "It needs no installer: the binary or the AppImage sets up its own system files at the first start.",
            "It runs on Ubuntu, Debian, Fedora, Arch, NixOS and SteamOS, on X11 or Wayland.",
          ].join(" "),
          customSets: [
            {
              label: "Getting started",
              description: "Install, first launch, quick start.",
              paths: ["docs/getting-started/**"],
            },
            {
              label: "Supported devices",
              description: "Per series compatibility list and feature matrix.",
              paths: ["docs/devices/**"],
            },
            {
              label: "Supported Linux",
              description: "Distributions and desktop environments.",
              paths: ["docs/linux/**"],
            },
            {
              label: "Features",
              description: "Each feature: modes, GPU modes, fan curves, power limits, lighting, battery, microphone, keys.",
              paths: ["docs/features/**"],
            },
            {
              label: "Troubleshooting",
              description: "Fixes for common issues, GPU modes, kernel modules, logs and raw WMI.",
              paths: ["docs/troubleshooting/**"],
            },
            {
              label: "Reference",
              description: "Config file, build from source, architecture, command line.",
              paths: ["docs/reference/**"],
            },
          ],
          // The window gallery is images only.
          exclude: ["docs/preview"],
          // Keep the screen reader text of key combos, drop the key caps.
          customSelectors: { all: ["kbd.sl-kbd-chord"] },
        }),

        starlightSiteGraph({
          graphConfig: {
            depth: 1,
            renderArrows: true,
            scale: 1.25,
            labelFontSize: 12,
            labelOffset: 12,
            nodeDefaultStyle: {
              shape: "circle",
              shapeSize: 6,
              shapeColor: "nodeColor1",
              strokeWidth: 0,
              colliderScale: 1.05,
              neighborScale: 0.55,
            },
            nodeCurrentStyle: {
              shapeColor: "nodeColor1",
              shapeSize: 9,
              strokeColor: "nodeColor1",
              strokeWidth: 2,
            },
            nodeVisitedStyle: {
              shapeColor: "nodeColor2",
            },
          },
          sitemapConfig: {
            styleRules: [
              [
                ["/docs/getting-started/**"],
                { shape: "triangle", shapeSize: 8, shapeColor: "nodeColor2" },
              ],
              [
                ["/docs/devices/**"],
                { shape: "square", shapeSize: 7, shapeColor: "nodeColor3", shapeCornerRadius: "20%" },
              ],
              [
                ["/docs/features/**"],
                { shape: "circle", shapeSize: 7, shapeColor: "nodeColor1" },
              ],
              [
                ["/docs/troubleshooting/**"],
                { shape: "star", shapePoints: 5, shapeSize: 9, shapeColor: "nodeColor5" },
              ],
              [
                ["/docs/"],
                {
                  shape: "star",
                  shapePoints: 6,
                  shapeSize: 12,
                  shapeColor: "nodeColor1",
                  strokeColor: "nodeColor1",
                  strokeWidth: 1,
                },
              ],
            ],
          },
        }),

        starlightLinksValidator({
          // The landing page at / is SSR, not a Starlight page.
          exclude: ["/"],
          errorOnRelativeLinks: false,
          errorOnInvalidHashes: true,
          errorOnLocalLinks: false,
        }),
      ],

      sidebar: [
        {
          label: "Getting started",
          items: [
            { label: "What is G-Helper", slug: "docs" },
            { label: "Install", slug: "docs/getting-started/install" },
            { label: "First launch", slug: "docs/getting-started/first-launch" },
            { label: "Quick start", slug: "docs/getting-started/quick-start" },
            { label: "Uninstall", slug: "docs/getting-started/uninstall" },
          ],
        },
        {
          label: "Supported devices",
          items: [
            { label: "Compatibility overview", slug: "docs/devices/overview" },
            { label: "ROG Zephyrus", slug: "docs/devices/zephyrus" },
            { label: "ROG Flow", slug: "docs/devices/flow" },
            { label: "ROG Strix and Scar", slug: "docs/devices/strix" },
            { label: "ROG Ally", slug: "docs/devices/ally" },
            { label: "TUF Gaming", slug: "docs/devices/tuf" },
            { label: "ProArt", slug: "docs/devices/proart" },
            { label: "Vivobook and Zenbook", slug: "docs/devices/vivobook-zenbook" },
            { label: "Lenovo", slug: "docs/devices/lenovo" },
            { label: "Kernel feature matrix", slug: "docs/devices/kernel-matrix" },
          ],
        },
        {
          label: "Supported Linux",
          items: [
            { label: "Distributions", slug: "docs/linux/distros" },
            { label: "Desktop environments", slug: "docs/linux/desktops" },
          ],
        },
        {
          label: "Window gallery",
          link: "/docs/preview/",
        },
        {
          label: "Features",
          items: [
            { label: "Performance modes", slug: "docs/features/performance-modes" },
            { label: "GPU mode switching", slug: "docs/features/gpu-modes" },
            { label: "Fan curves", slug: "docs/features/fan-curves" },
            { label: "Power limits (PPT)", slug: "docs/features/power-limits" },
            { label: "Keyboard and lighting", slug: "docs/features/keyboard-rgb" },
            { label: "Screen and MiniLED", slug: "docs/features/screen" },
            { label: "Battery care", slug: "docs/features/battery" },
            { label: "Special keys", slug: "docs/features/special-keys" },
            { label: "Auto start and tray", slug: "docs/features/autostart-tray" },
            { label: "Undervolting", slug: "docs/features/amd-undervolting" },
            { label: "Virtual microphone", slug: "docs/features/microphone" },
            { label: "Mice and peripherals", slug: "docs/features/peripherals" },
          ],
        },
        {
          label: "Troubleshooting",
          items: [
            { label: "Common issues", slug: "docs/troubleshooting/common-issues" },
            { label: "GPU mode stuck", slug: "docs/troubleshooting/gpu-stuck" },
            { label: "Raw WMI mode", slug: "docs/troubleshooting/raw-wmi" },
            { label: "Logs and diagnostics", slug: "docs/troubleshooting/logs" },
            { label: "Kernel modules", slug: "docs/troubleshooting/kernel-modules" },
          ],
        },
        {
          label: "Reference",
          items: [
            { label: "Config file", slug: "docs/reference/config" },
            { label: "Build from source", slug: "docs/reference/build" },
            { label: "Architecture", slug: "docs/reference/architecture" },
            { label: "Command line", slug: "docs/reference/cli" },
          ],
        },
        {
          label: "Changelog",
          collapsed: true,
          items: makeChangelogsSidebarLinks([
            { type: "all", base: "docs/changelog", label: "All versions" },
            { type: "recent", base: "docs/changelog", count: 5 },
          ]),
        },
        {
          label: "Support the project",
          link: "/docs/support/",
          attrs: { class: "sl-sidebar-support-link" },
        },
      ],
    }),
    // Fails the build on broken internal links and SEO errors in the built HTML.
    seoEnforcer({
      // Generated by starlight-changelogs: one page per version list.
      exclude: ["404.html", "docs/changelog/**"],
      rules: {
        title: { minLength: 20 },
        // The landing page at / is SSR, so it is not in the build output.
        internalLinks: { ignore: ["/"] },
      },
    }),
  ],

  vite: {
    build: {
      // Keep service-worker style entries un-hashed so deploys do not
      // invalidate cached references. Mirrors the original landing config.
      rollupOptions: {
        output: {
          entryFileNames: "[name].js",
        },
      },
    },
  },

  adapter: netlify(),
});
