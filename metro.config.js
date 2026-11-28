const { getDefaultConfig } = require("expo/metro-config");
const { NativeMetro } = require("@effect/ui-native/node");

/** @type {import("expo/metro-config").MetroConfig} */
const config = getDefaultConfig(__dirname);

module.exports = NativeMetro.withEffectUi(config);
