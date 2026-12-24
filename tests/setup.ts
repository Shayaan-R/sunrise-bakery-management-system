// Module owner: Ahmed Razan Ali Naseer (25046914). Practice project, written with AI assistance.
import { execSync } from "child_process";

/** Applies the migrations to the test database and loads the sample data before the tests run. */
export default function setup() {
  const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? "mysql://sbms:sbms@localhost:3306/sbms_test" };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "pipe" });
}
