import { expect, it } from "vitest";
import { coachingFailure } from "./failure";

it("explains recovery from a throttled browser without exposing its response", () => {
  for (const code of ["appCheck/initial-throttle", "appCheck/throttled"]) {
    const text = coachingFailure({ code, message: "private-token" }, "cloud");
    expect(text).toMatch(/reload/i);
    expect(text).toMatch(/unfinished answer/i);
    expect(text).toMatch(/approve/i);
    expect(text).not.toMatch(/private-token|debug token/);
  }
});

it("identifies App Check failures without echoing sensitive messages", () => {
  const text = coachingFailure(
    { code: "appCheck/fetch-status-error", message: "private-token-and-code" },
    "cloud",
  );
  expect(text).toContain("App Check");
  expect(text).toContain("appCheck/fetch-status-error");
  expect(text).not.toContain("private-token-and-code");
});
it("does not expose unknown error objects or untrusted codes", () => {
  expect(
    coachingFailure(
      { code: "private-instruction", message: "private-text" },
      "cloud",
    ),
  ).not.toContain("private");
});
