// Link preview bots skip pages with status 404, so they get the 404 page
// with status 200 and its og image. Browsers and search engines still get 404.
const BOTS =
  /facebookexternalhit|facebot|twitterbot|slackbot|discordbot|telegrambot|whatsapp|linkedinbot|mastodon|redditbot|skypeuripreview|embedly|pinterest/i;

export default async (request: Request, context: { next: () => Promise<Response> }) => {
  const response = await context.next();
  if (response.status !== 404 || !BOTS.test(request.headers.get("user-agent") ?? "")) return response;
  const headers = new Headers(response.headers);
  headers.append("Vary", "User-Agent");
  return new Response(response.body, { status: 200, headers });
};

export const config = {
  path: "/*",
  excludedPath: ["/_astro/*", "/og/*", "/ui-screenshots/*", "/pagefind/*"],
};
