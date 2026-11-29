import { createRequire } from "node:module";
import * as Path from "node:path";
import { describe, expect, it } from "vitest";

const rootRequire = createRequire(
  Path.resolve(import.meta.dirname, "../package.json"),
);

describe("react-native-worklets resolution", () => {
  it("resolves the same react-native-worklets version for babel-preset-expo and react-native-reanimated", () => {
    const pkg = rootRequire("./package.json") as {
      readonly dependencies: Readonly<Record<string, string>>;
    };
    const bundled = rootRequire("expo/bundledNativeModules.json") as Readonly<
      Record<string, string>
    >;
    const rootWorkletsPkg = rootRequire("react-native-worklets/package.json") as {
      readonly version: string;
    };
    const reanimatedRequire = createRequire(
      rootRequire.resolve("react-native-reanimated/package.json"),
    );
    const reanimatedWorkletsPkg = reanimatedRequire(
      "react-native-worklets/package.json",
    ) as { readonly version: string };

    expect(pkg.dependencies["react-native-worklets"]).toBe(
      bundled["react-native-worklets"],
    );
    expect(reanimatedWorkletsPkg.version).toBe(rootWorkletsPkg.version);
  });
});
