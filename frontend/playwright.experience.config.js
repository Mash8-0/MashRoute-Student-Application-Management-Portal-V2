import { defineConfig } from "@playwright/test";
import profileConfig from "./playwright.profile.config";

export default defineConfig({
  ...profileConfig,
  testMatch: "experience.spec.js",
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/experience-results.json" }],
  ],
});
