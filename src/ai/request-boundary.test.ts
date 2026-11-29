import { describe, it, expect, vi } from "vitest";
import { boundedRequest } from "./request-boundary";
describe("bounded AI requests", () => {
  it("never starts an already cancelled operation", async () => {
    const controller = new AbortController();
    controller.abort();
    let started = false;
    await expect(
      boundedRequest(async () => {
        started = true;
        return 1;
      }, controller.signal),
    ).rejects.toBeDefined();
    expect(started).toBe(false);
  });
  it("settles cancellation without waiting for native inference", async () => {
    const controller = new AbortController();
    let release: (n: number) => void = () => {};
    const waiting = boundedRequest(
      () =>
        new Promise<number>((resolve) => {
          release = resolve;
        }),
      controller.signal,
    );
    // Let the native operation start; cancellation must settle even though its
    // underlying promise ignores AbortSignal and has not resolved.
    await Promise.resolve();
    controller.abort();
    await expect(waiting).rejects.toThrow(/cancel/i);
    release(3);
  });
  it("times out a stalled operation and rejects its late result", async () => {
    vi.useFakeTimers();
    try {
      const controller = new AbortController();
      const result = boundedRequest(
        () => new Promise(() => {}),
        controller.signal,
        100,
      );
      const assertion = expect(result).rejects.toThrow(/timed out/i);
      await vi.advanceTimersByTimeAsync(101);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });
  it("returns a completed operation normally", async () => {
    expect(
      await boundedRequest(async () => 42, new AbortController().signal),
    ).toBe(42);
  });
});
