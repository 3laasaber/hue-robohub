import { describe, expect, it } from "vitest";
import { isNoise } from "./error-noise";

describe("isNoise", () => {
  it("drops errors from scripts that aren't the site's", () => {
    expect(
      isNoise(
        "Uncaught Error: Error invoking postMessage: Java object is gone",
        "iabjs://navigation_performance_logger_android:1:11722",
      ),
    ).toBe(true);
    expect(isNoise("boom", "chrome-extension://abc/content.js:1:2")).toBe(true);
    expect(isNoise("boom", "safari-web-extension://abc/x.js:3:4")).toBe(true);
    expect(isNoise("Script error.")).toBe(true);
    expect(isNoise("Cannot read window.ethereum")).toBe(true);
  });
  it("keeps the site's own errors", () => {
    expect(
      isNoise("Uncaught TypeError: i is not a function", "/_next/static/chunks/39_j1bdzreq0m.js:1:114740"),
    ).toBe(false);
    expect(isNoise("TypeError: x is undefined", "https://buildxhue.com/_next/static/chunks/a.js:1:2")).toBe(
      false,
    );
    expect(isNoise("TypeError: x is undefined")).toBe(false);
  });
});
