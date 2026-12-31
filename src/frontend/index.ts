interface FrontendEnv {
  ASSETS: Fetcher;
}

async function handle(request: Request, env: FrontendEnv): Promise<Response> {
  const url = new URL(request.url);
  if (url.hostname === "hadimar-web.n6378056.workers.dev") {
    url.hostname = "hadimar-api.n6378056.workers.dev";
    return Response.redirect(url.toString(), 302);
  }
  const response = await env.ASSETS.fetch(request);
  // An unknown path gets the app page. Under /audio/ that page would also get
  // the one-year cache time of a recording, so a browser would keep it even
  // after the recording exists.
  if (
    url.pathname.startsWith("/audio/") &&
    response.headers.get("content-type")?.startsWith("text/html")
  )
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  return response;
}

export default { fetch: handle } satisfies ExportedHandler<FrontendEnv>;
