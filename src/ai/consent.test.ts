import { describe, expect, it } from "vitest";
import { approvePayload, dispatchApproved, readCoaching } from "./consent";

const valid =
  '{"observation":"Quantity is ignored.","hint":"Trace two items.","question":"What should qty change?","focus":"logic"}';
describe("exact cloud consent", () => {
  it("blocks dispatch when code changes during attestation", async () => {
    let payload = "original";
    let sent = false;
    const grant = approvePayload(payload, () => payload);
    await expect(
      dispatchApproved(
        grant,
        async () => {
          payload = "edited";
        },
        async () => {
          sent = true;
          return valid;
        },
      ),
    ).rejects.toThrow(/changed/i);
    expect(sent).toBe(false);
  });
  it("discards a response after revocation", async () => {
    const grant = approvePayload("payload", () => "payload");
    await expect(
      dispatchApproved(
        grant,
        async () => {},
        async () => {
          grant.revoke();
          return valid;
        },
      ),
    ).rejects.toThrow(/revoked/i);
  });
  it("sends only the exact approved payload and validates the response", async () => {
    const grant = approvePayload('{"code":"safe"}', () => '{"code":"safe"}');
    const result = await dispatchApproved(
      grant,
      async () => {},
      async (payload) => {
        expect(payload).toBe('{"code":"safe"}');
        return valid;
      },
    );
    expect(result.focus).toBe("logic");
    expect(() => readCoaching('{"hint":"Just pass them"}')).toThrow();
    expect(() =>
      readCoaching(valid.replace("Quantity is ignored.", "x".repeat(401))),
    ).toThrow();
  });
});
