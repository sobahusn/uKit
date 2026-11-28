import * as Path from "node:path";
import { NativeVitest } from "@effect/ui-native/node";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [NativeVitest.plugin()],
  resolve: {
    alias: [
      {
        find: "@",
        replacement: Path.resolve(import.meta.dirname, "src"),
      },
      {
        find: /^react-native$/,
        replacement: Path.resolve(
          import.meta.dirname,
          "tests/mocks/react-native.ts",
        ),
      },
    ],
  },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
});
