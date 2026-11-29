// Native device inference may ignore AbortSignal. Bound the UI wait and reject
// late values without claiming to stop GPU/native computation.
export async function boundedRequest<T>(
  start: () => Promise<T>,
  signal: AbortSignal,
  timeoutMs = 60000,
): Promise<T> {
  signal.throwIfAborted();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let abort: () => void = () => {};
  const boundary = new Promise<never>((_, reject) => {
    abort = () =>
      reject(
        new Error("AI request cancelled. Pending output will be discarded."),
      );
    signal.addEventListener("abort", abort, { once: true });
    timeout = setTimeout(
      () =>
        reject(
          new Error(
            "AI request timed out. Retry with a smaller scope or choose cloud explicitly.",
          ),
        ),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([
      Promise.resolve().then(() => {
        signal.throwIfAborted();
        return start();
      }),
      boundary,
    ]);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}
