import { Native } from "@effect/ui-native";
import { Atom, AtomRegistry } from "effect/reactivity";
import { type AppTheme, THEMES } from "../../theme/themes";
import type {
  AnimatedButtonIcon,
  DownloadButtonStatus,
} from "./AnimatedDownloadButton";

export interface DownloadButtonAtomEntry {
  readonly status: DownloadButtonStatus;
  readonly progress: number;
}

export const downloadButtonAtom = Atom.make<
  ReadonlyMap<string, DownloadButtonAtomEntry>
>(new Map());

export const downloadButtonRegistry = AtomRegistry.make();

export function setDownloadButtonState(
  id: string,
  entry: DownloadButtonAtomEntry,
): void {
  downloadButtonRegistry.update(downloadButtonAtom, (prev) => {
    const next = new Map(prev);
    next.set(id, entry);
    return next;
  });
}

export function getDownloadButtonState(
  id: string,
): DownloadButtonAtomEntry {
  return (
    downloadButtonRegistry.get(downloadButtonAtom).get(id) ?? {
      status: "idle",
      progress: 0,
    }
  );
}

const animatedDownloadButtonElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      { press: Record<string, never> },
      "ukit-animated-download-button"
    >("ukit-animated-download-button"),
  { viewName: "RCTView" },
);

export interface M3AnimatedDownloadButtonOptions<Msg> {
  readonly status: DownloadButtonStatus;
  readonly progress: number;
  readonly icon?: AnimatedButtonIcon | undefined;
  readonly idleLabel?: string | undefined;
  readonly downloadingLabel?: string | undefined;
  readonly completedLabel?: string | undefined;
  readonly errorLabel?: string | undefined;
  readonly compact?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly theme?: AppTheme | undefined;
  readonly onPress: Msg;
}

export function m3AnimatedDownloadButton<Msg>(
  _h: Native.H<Msg>,
  options: M3AnimatedDownloadButtonOptions<Msg>,
) {
  const theme = options.theme ?? THEMES.charcoal;
  return (
    animatedDownloadButtonElement as Native.Element<
      Msg,
      never,
      { press: Record<string, never> },
      "ukit-animated-download-button"
    >
  )
    .prop("status", options.status)
    .prop("progress", options.progress)
    .prop("icon", options.icon ?? "download")
    .prop("idleLabel", options.idleLabel)
    .prop("downloadingLabel", options.downloadingLabel)
    .prop("completedLabel", options.completedLabel)
    .prop("errorLabel", options.errorLabel)
    .prop("compact", options.compact ?? false)
    .prop("disabled", options.disabled ?? false)
    .prop("themeId", theme.id)
    .on("press", options.onPress);
}
