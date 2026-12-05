import { defineConfig } from "vitest/config";

/**
 * S30-1: Claude runs the acceptance cards; Dhruv reviews the figures. These runs are kept OUT of the
 * normal gate (`npx vitest run --root .` only collects *.test.ts), so they never change its count.
 * Run from book-buddha/:  npx vitest run --root . --config acceptance/vitest.acceptance.config.ts
 * Each area writes acceptance/results/<area>.json; acceptance/build-report.cjs turns those into the
 * one review page.
 */
export default defineConfig({
  test: {
    include: ["acceptance/**/*.run.ts"],
    fileParallelism: false,
  },
});
