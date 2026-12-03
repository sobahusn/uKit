import { Native } from "@effect/ui-native";
import { type AppTheme, THEMES } from "../../theme/themes";
import { type FileCategory } from "../../utils/mimeDetector";

export interface SortableFileItem {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly category: FileCategory;
}

export interface M3FileQueueOptions<Msg> {
  readonly items: readonly SortableFileItem[];
  readonly onRemove: (id: string) => Msg;
  readonly onReorder: (fromIndex: number, toIndex: number) => Msg;
  readonly onAddMore?: Msg | undefined;
  readonly canAddMore?: boolean | undefined;
  readonly theme?: AppTheme | undefined;
}

const draggableQueueElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      {
        reorder: { readonly fromIndex: number; readonly toIndex: number };
        remove: { readonly id: string };
        addMore: Record<string, never>;
      },
      "ukit-draggable-queue"
    >("ukit-draggable-queue"),
  { viewName: "RCTView" },
);

export function m3FileQueue<Msg>(
  _h: Native.H<Msg>,
  options: M3FileQueueOptions<Msg>,
) {
  const theme = options.theme ?? THEMES.charcoal;
  const canAddMore = Boolean(options.canAddMore && options.onAddMore !== undefined);

  const builder = (
    draggableQueueElement as Native.Element<
      Msg,
      never,
      {
        reorder: { readonly fromIndex: number; readonly toIndex: number };
        remove: { readonly id: string };
        addMore: Record<string, never>;
      },
      "ukit-draggable-queue"
    >
  )
    .prop("items", options.items)
    .prop("themeId", theme.id)
    .prop("canAddMore", canAddMore)
    .on("reorder", ({ fromIndex, toIndex }) =>
      options.onReorder(fromIndex, toIndex),
    )
    .on("remove", ({ id }) => options.onRemove(id));

  return options.onAddMore !== undefined
    ? builder.on("addMore", () => options.onAddMore as Msg)
    : builder;
}
