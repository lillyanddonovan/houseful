import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isLocalNetworkHost, requestOriginFrom } from "@/lib/request-origin";

describe("request origin detection", () => {
  it("keeps LAN development requests on http", () => {
    assert.equal(
      requestOriginFrom("10.0.0.31:3000", null),
      "http://10.0.0.31:3000",
    );
    assert.equal(
      requestOriginFrom("192.168.1.25:3000", null),
      "http://192.168.1.25:3000",
    );
  });

  it("uses forwarded https behind a production proxy", () => {
    assert.equal(
      requestOriginFrom("houseful.example.com", "https", "http"),
      "https://houseful.example.com",
    );
  });

  it("handles forwarded comma lists and local hostnames", () => {
    assert.equal(
      requestOriginFrom("houseful.example.com, internal", "https,http"),
      "https://houseful.example.com",
    );
    assert.equal(isLocalNetworkHost("localhost:3000"), true);
    assert.equal(isLocalNetworkHost("my-ipad.local:3000"), true);
    assert.equal(isLocalNetworkHost("houseful.example.com"), false);
  });
});
