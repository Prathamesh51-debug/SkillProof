export function coachingFailure(
  error: unknown,
  mode: "device" | "cloud",
): string {
  const candidate =
    error && typeof error === "object" && "code" in error
      ? (error as { code?: unknown }).code
      : undefined;
  const code =
    typeof candidate === "string" &&
    /^(appCheck|ai)\/[a-z-]{1,60}$/.test(candidate)
      ? candidate
      : undefined;
  if (code === "appCheck/initial-throttle" || code === "appCheck/throttled")
    return `App Check browser verification was rejected (${code}). Copy any unfinished answer, reload this page, then review and approve the request again. If it keeps failing, contact the app owner.`;
  if (code?.startsWith("appCheck/"))
    return `App Check could not attest this browser (${code}). For development, register this origin’s debug token privately in Firebase Console. For production, verify the site key and allowed domain.`;
  const message =
    mode === "cloud"
      ? "Cloud coaching failed, was revoked, or became outdated. Check App Check registration and connectivity, then review and approve again."
      : "Device coaching did not return a current, valid hint. Check Settings and model availability, then retry. No cloud fallback was used.";
  return code ? `${message} Error code: ${code}.` : message;
}
