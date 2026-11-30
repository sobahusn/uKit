import { Native } from "@effect/ui-native";

const imageElement = Native.defineView(
  () => new Native.Element<never, never, object, "ukit-image">("ukit-image"),
  { viewName: "RCTImageView" },
);

export function ukitImage<Msg>(
  _h: Native.H<Msg>,
  options: {
    readonly uri: string;
    readonly width: number;
    readonly height: number;
    readonly borderRadius?: number | undefined;
    readonly resizeMode?: "cover" | "contain" | undefined;
  },
) {
  return (imageElement as Native.Element<Msg, never, object, "ukit-image">)
    .prop("uri", options.uri)
    .prop("resizeMode", options.resizeMode ?? "cover")
    .style({
      width: options.width,
      height: options.height,
      ...(options.borderRadius !== undefined
        ? { borderRadius: options.borderRadius }
        : {}),
    });
}
