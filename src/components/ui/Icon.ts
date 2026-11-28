import { Native } from "@effect/ui-native";
import { colors } from "../../theme/tokens";

export type UkitIconName =
  | "LayoutGrid"
  | "History"
  | "SlidersHorizontal"
  | "Menu"
  | "WifiOff"
  | "FilePlus2"
  | "Scissors"
  | "RotateCw"
  | "FileImage"
  | "Images"
  | "Minimize2"
  | "RefreshCw"
  | "Crop"
  | "FileCode2"
  | "FolderUp"
  | "FolderOpen"
  | "ImagePlus"
  | "GripVertical"
  | "Share2"
  | "Download"
  | "Trash2"
  | "UserSquare2"
  | "X"
  | "Check"
  | "ArrowUp"
  | "ArrowDown"
  | "Plus"
  | "HardDrive"
  | "Info";

const iconElement = Native.defineView(
  () => new Native.Element<any, never, object, "ukit-icon">("ukit-icon"),
  { viewName: "RCTView" },
);

export function ukitIcon<Msg>(
  _h: Native.H<Msg>,
  options: {
    readonly name: UkitIconName;
    readonly size?: number | undefined;
    readonly color?: string | undefined;
    readonly strokeWidth?: number | undefined;
  },
) {
  return (iconElement as Native.Element<Msg, never, object, "ukit-icon">)
    .prop("name", options.name)
    .prop("size", options.size ?? 20)
    .prop("color", options.color ?? colors.ink.primary)
    .prop("strokeWidth", options.strokeWidth ?? 2);
}
