import { config as loadEnvironment } from "dotenv";
import { defineConfig } from "prisma/config";

loadEnvironment({ path: new URL("../../.env", import.meta.url), quiet: true });

const generateOnlyDatabaseUrl =
  "postgresql://generate:generate@localhost:5432/generate_only?schema=public";
const isGenerateCommand = process.argv.includes("generate");
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl && !isGenerateCommand) {
  throw new Error(
    "DATABASE_URL is required for Prisma commands other than generate. Copy .env.example to .env first.",
  );
}

export default defineConfig({
  datasource: {
    url: databaseUrl ?? generateOnlyDatabaseUrl,
  },
  migrations: {
    path: "prisma/migrations",
  },
  schema: "prisma/schema.prisma",
});
