import { defineCollection } from "astro:content";
import { docsLoader } from "@astrojs/starlight/loaders";
import { docsSchema } from "@astrojs/starlight/schema";
import { changelogsLoader } from "starlight-changelogs/loader";

export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
  // App release notes, read from the app repo at build time.
  changelogs: defineCollection({
    loader: changelogsLoader([
      {
        provider: "conventional-changelog",
        base: "docs/changelog",
        changelog: "https://raw.githubusercontent.com/utajum/g-helper-linux/master/CHANGELOG.md",
      },
    ]),
  }),
};
