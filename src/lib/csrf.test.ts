import { describe, expect, it } from "vitest";
import { assertSameOrigin } from "./csrf";
import { BadRequestError, ForbiddenError } from "./errors";

describe("CSRF origin checks", () => {
  it("allows safe GET requests without headers", () => {
    const req = new Request("https://app.example.com/api/invoices", { method: "GET" });
    expect(() => assertSameOrigin(req)).not.toThrow();
  });

  it("allows same-origin POST with application/json", () => {
    const req = new Request("https://app.example.com/api/invoices", {
      method: "POST",
      headers: {
        host: "app.example.com",
        origin: "https://app.example.com",
        "sec-fetch-site": "same-origin",
        "content-type": "application/json",
      },
    });
    expect(() => assertSameOrigin(req)).not.toThrow();
  });

  it("blocks mismatched Origin header", () => {
    const req = new Request("https://app.example.com/api/invoices", {
      method: "POST",
      headers: {
        host: "app.example.com",
        origin: "https://evil.example.com",
        "content-type": "application/json",
      },
    });
    expect(() => assertSameOrigin(req)).toThrow(ForbiddenError);
  });

  it("blocks cross-site Sec-Fetch-Site header", () => {
    const req = new Request("https://app.example.com/api/invoices", {
      method: "POST",
      headers: {
        host: "app.example.com",
        "sec-fetch-site": "cross-site",
        "content-type": "application/json",
      },
    });
    expect(() => assertSameOrigin(req)).toThrow(ForbiddenError);
  });

  it("blocks mismatched Referer when Origin is absent", () => {
    const req = new Request("https://app.example.com/api/invoices", {
      method: "PATCH",
      headers: {
        host: "app.example.com",
        referer: "https://attacker.test/form.html",
        "content-type": "application/json",
      },
    });
    expect(() => assertSameOrigin(req)).toThrow(ForbiddenError);
  });

  it("blocks non-JSON POST payloads", () => {
    const req = new Request("https://app.example.com/api/invoices", {
      method: "POST",
      headers: {
        host: "app.example.com",
        origin: "https://app.example.com",
        "content-type": "application/x-www-form-urlencoded",
      },
    });
    expect(() => assertSameOrigin(req)).toThrow(BadRequestError);
  });
});
