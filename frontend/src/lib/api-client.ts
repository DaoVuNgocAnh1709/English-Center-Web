const api = process.env.NEXT_PUBLIC_API_URL || "/api";

let refreshPromise: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = fetch(`${api}/auth/refresh`, {
    method: "POST",
    credentials: "include",
  })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

async function fetchWithRetry(url: string, options: RequestInit): Promise<Response> {
  try {
    return await fetch(url, options);
  } catch {
    // On iOS Safari / mobile networks, an idle keep-alive socket can be reset
    // ("TypeError: Load failed"). Retrying once establishes a fresh socket.
    await new Promise((resolve) => setTimeout(resolve, 450));
    return fetch(url, options);
  }
}

export async function apiFetch(
  pathOrUrl: string,
  init?: RequestInit,
): Promise<Response> {
  const url = pathOrUrl.startsWith("http") || pathOrUrl.startsWith("/")
    ? (pathOrUrl.startsWith(api) || pathOrUrl.startsWith("http") ? pathOrUrl : `${api}${pathOrUrl}`)
    : `${api}/${pathOrUrl}`;

  const options: RequestInit = {
    ...init,
    credentials: init?.credentials ?? "include",
  };

  let response = await fetchWithRetry(url, options);

  if (
    response.status === 401 &&
    !url.endsWith("/auth/login") &&
    !url.endsWith("/auth/refresh") &&
    !url.endsWith("/auth/logout")
  ) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await fetchWithRetry(url, options);
    }
  }

  return response;
}
