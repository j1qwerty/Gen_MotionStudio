export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const form = body instanceof FormData;
  const r = await fetch("/api/" + path, {
    method,
    headers: form || !body ? {} : { "Content-Type": "application/json" },
    body: form ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(
      path === "ai/generate" || path.endsWith("/test") ? 7_210_000 : 360_000,
    ),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok) {
    const d = result?.detail;
    throw Error(
      Array.isArray(d)
        ? d
            .map((x) =>
              typeof x === "string" ? x : x.loc?.join(".") + " " + x.msg,
            )
            .join(" · ")
        : typeof d === "string"
          ? d
          : "Request failed (" + r.status + ")",
    );
  }
  return result;
}
export function notice(msg: unknown) {
  window.dispatchEvent(
    new CustomEvent("notice", {
      detail: msg instanceof Error ? msg.message : String(msg),
    }),
  );
}
