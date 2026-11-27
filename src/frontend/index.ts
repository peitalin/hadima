interface FrontendEnv {
  ASSETS: Fetcher;
}

function handle(
  request: Request,
  env: FrontendEnv,
): Promise<Response> | Response {
  const url = new URL(request.url);
  if (url.hostname === "hadimar-web.n6378056.workers.dev") {
    url.hostname = "hadimar-api.n6378056.workers.dev";
    return Response.redirect(url.toString(), 302);
  }
  return env.ASSETS.fetch(request);
}

export default { fetch: handle } satisfies ExportedHandler<FrontendEnv>;
