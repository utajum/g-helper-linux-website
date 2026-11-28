# G-Helper for Linux

Website for G-Helper Linux - ASUS laptop control application.

**[g-helper-linux.elevatech.xyz](https://g-helper-linux.elevatech.xyz)**

Built with [Astro](https://astro.build).

## Development

```sh
pnpm install
pnpm dev
```

## Build

```sh
pnpm build
```

The window gallery images in `apps/site/public/ui-screenshots/` are committed. To draw them again, run `FORCE_SNAPSHOTS=1 pnpm --filter site extract-ui-snapshots`. It needs .NET. It uses the app source from `G_HELPER_LOCAL_SOURCE` or `../g-helper-linux`, else it clones it from GitHub.

The build fails on broken internal links (`starlight-links-validator`, `astro-seo-enforcer`) and on SEO errors in the built HTML.
