import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // Migrations need the direct (unpooled) connection.
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED! },
  // neon_auth belongs to Neon Auth: never create or alter it.
  schemaFilter: ["public"],
});
