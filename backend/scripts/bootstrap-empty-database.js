// Explicit empty-database bootstrap; never use on a populated installation.
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
async function main() {
  if (process.env.MASHROUTE_EMPTY_DATABASE_BOOTSTRAP !== "1")
    throw new Error(
      "Set MASHROUTE_EMPTY_DATABASE_BOOTSTRAP=1 only for a verified empty database",
    );
  const db = new PrismaClient();
  try {
    const tables =
      await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public'`;
    if (tables.length)
      throw new Error(
        "Database is not empty; use the reviewed existing-database baseline procedure",
      );
  } finally {
    await db.$disconnect();
  }
  const root = path.resolve(__dirname, "..");
  const cli = path.join(root, "node_modules/prisma/build/index.js");
  const run = (args) => {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    });
    if (result.status)
      throw new Error(
        "Bootstrap stopped; inspect migration state before retrying",
      );
  };
  run([
    "db",
    "execute",
    "--file",
    "prisma/bootstrap/20260816-baseline.sql",
    "--schema",
    "prisma/schema.prisma",
  ]);
  for (const migration of fs
    .readdirSync(path.join(root, "prisma/migrations"))
    .filter((n) => n < "20261029000000")
    .sort())
    if (
      fs.existsSync(
        path.join(root, "prisma/migrations", migration, "migration.sql"),
      )
    )
      run(["migrate", "resolve", "--applied", migration]);
  run(["migrate", "deploy"]);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
