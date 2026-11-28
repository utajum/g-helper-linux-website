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

`pnpm build` refreshes the UI data and the window gallery from the app source in `../g-helper-linux`, so it needs that checkout and .NET. Commit the changed files in `apps/site/src/data/` and `apps/site/public/ui-screenshots/`. Netlify skips this step and uses the committed files (see `netlify.toml`).

The build fails on broken internal links (`starlight-links-validator`, `astro-seo-enforcer`) and on SEO errors in the built HTML.
