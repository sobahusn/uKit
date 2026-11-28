import * as Path from "node:path";
import { NativeVitest } from "@effect/ui-native/node";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [NativeVitest.plugin()],
  resolve: {
    alias: {
      "@": Path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
});
