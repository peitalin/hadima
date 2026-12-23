const checkEvery = 60_000;
let checkedAt = 0;

// An open window keeps its app code while the cards sync, so new card fields
// can reach code that does not know them. Each build gives its script a new
// name; a different name on the server means that a newer version is ready.
export async function newVersionReady(): Promise<boolean> {
  if (Date.now() - checkedAt < checkEvery) return false;
  checkedAt = Date.now();
  try {
    const response = await fetch("/", { cache: "no-store" });
    if (!response.ok) return false;
    const latest = scriptPath(
      new DOMParser().parseFromString(await response.text(), "text/html"),
    );
    return latest !== null && latest !== scriptPath(document);
  } catch {
    // Offline, or the sign-in expired. The next check tries again.
    return false;
  }
}
function scriptPath(page: Document): string | null {
  return (
    page
      .querySelector('script[type="module"][src^="/assets/"]')
      ?.getAttribute("src") ?? null
  );
}
