import { getCollection } from "astro:content";
import { OGImageRoute } from "astro-og-canvas";

// One social preview image per docs page, made at build time: /og/<id>.png
export const prerender = true;

// The 404 page keeps the main og-image.png.
const entries = (await getCollection("docs")).filter((e) => e.id !== "404");
const pages = Object.fromEntries(entries.map(({ id, data }) => [id, data]));

export const { getStaticPaths, GET } = await OGImageRoute({
  pages,
  getImageOptions: (_path, page) => ({
    title: page.title,
    description: page.description,
    logo: { path: "./public/icon-192.png", size: [96] },
    bgGradient: [
      [17, 17, 17],
      [28, 30, 36],
    ],
    // og-penguin.svg on a transparent 1200x630 canvas, top right.
    bgImage: { path: "./src/assets/og-penguin.png" },
    border: { color: [74, 158, 255], width: 12, side: "inline-start" },
    padding: 80,
    font: {
      title: { size: 64, weight: "Bold", families: ["Noto Sans"] },
      description: { size: 34, color: [190, 196, 206], lineHeight: 1.35, families: ["Noto Sans"] },
    },
    fonts: [
      "https://api.fontsource.org/v1/fonts/noto-sans/latin-400-normal.ttf",
      "https://api.fontsource.org/v1/fonts/noto-sans/latin-700-normal.ttf",
    ],
  }),
});
