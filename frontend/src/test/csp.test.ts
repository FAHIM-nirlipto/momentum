import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// The production CSP (security-headers.conf) allows the inline theme script in index.html by hash only.
describe("content security policy", () => {
  const root = resolve(__dirname, "../..");
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  const headers = readFileSync(resolve(root, "security-headers.conf"), "utf8");

  it("pins the hash of every inline script", () => {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(inline.length).toBeGreaterThan(0);
    for (const body of inline) {
      const hash = `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;
      expect(headers).toContain(hash);
    }
  });

  it("allows every external origin index.html loads", () => {
    const origins = [...html.matchAll(/(?:href|src)="(https:\/\/[^/"]+)/g)].map((m) => m[1]);
    for (const origin of origins) expect(headers).toContain(origin);
  });
});
