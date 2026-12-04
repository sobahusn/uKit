import { Native } from "@effect/ui-native";
import { THEMES } from "../../theme/themes";

export type UkitIconName =
  | "LayoutGrid"
  | "List"
  | "ArrowUpDown"
  | "Heart"
  | "ScanLine"
  | "Camera"
  | "Wand2"
  | "ChevronLeft"
  | "ChevronRight"
  | "ChevronDown"
  | "ArrowRight"
  | "History"
  | "Settings"
  | "WifiOff"
  | "FilePlus2"
  | "Scissors"
  | "RotateCw"
  | "Stamp"
  | "FileImage"
  | "FileText"
  | "Images"
  | "Maximize2"
  | "Minimize2"
  | "RefreshCw"
  | "Crop"
  | "ShieldAlert"
  | "ShieldCheck"
  | "FileCode2"
  | "FileArchive"
  | "QrCode"
  | "FolderUp"
  | "FolderOpen"
  | "ImagePlus"
  | "GripVertical"
  | "Share2"
  | "Download"
  | "Trash2"
  | "User"
  | "LogOut"
  | "Palette"
  | "SlidersHorizontal"
  | "Smartphone"
  | "Tag"
  | "Info"
  | "X"
  | "Check"
  | "CheckCircle2"
  | "ArrowUp"
  | "ArrowDown"
  | "Plus"
  | "HardDrive"
  | "ZoomIn"
  | "Send"
  | "Lock"
  | "PenTool"
  | "Eye"
  | "EyeOff"
  | "Star"
  | "Wifi"
  | "Copy"
  | "Laptop"
  | "FolderPlus";

const iconElement = Native.defineView(
  () => new Native.Element<never, never, object, "ukit-icon">("ukit-icon"),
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
    .prop("color", options.color ?? THEMES.charcoal.colors.ink.primary)
    .prop("strokeWidth", options.strokeWidth ?? 1.9);
}
