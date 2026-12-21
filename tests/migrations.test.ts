import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// neon_auth belongs to Neon Auth. drizzle-kit generate re-emits CREATE TABLE "neon_auth"."user" every time,
// so this guards against a regenerated migration ever creating or altering that schema.
const dir = join(process.cwd(), "drizzle");

describe("migrations", () => {
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
    it(`${file} never creates, alters or drops neon_auth objects`, () => {
      const sql = readFileSync(join(dir, file), "utf8")
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n");
      // The statement's own target must not be in neon_auth; foreign keys that REFERENCE neon_auth."user" are fine.
      expect(sql).not.toMatch(
        /(CREATE|ALTER|DROP)\s+(TABLE|SCHEMA|INDEX|TYPE|VIEW|FUNCTION)\s+(IF\s+(NOT\s+)?EXISTS\s+)?"?neon_auth"?/i,
      );
      expect(sql).not.toMatch(/\bON\s+"?neon_auth"?\./i); // CREATE INDEX … ON neon_auth.x
    });
  }
});
