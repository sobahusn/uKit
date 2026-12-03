import { Native } from "@effect/ui-native";
import {
  type AppTheme,
  layout,
  makeTypography,
  THEMES,
} from "../../theme/themes";
import { type FileCategory } from "../../utils/mimeDetector";
import { ukitIcon } from "./Icon";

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
      },
      "ukit-draggable-queue"
    >("ukit-draggable-queue"),
  { viewName: "RCTView" },
);

export function m3FileQueue<Msg>(
  h: Native.H<Msg>,
  options: M3FileQueueOptions<Msg>,
) {
  const theme = options.theme ?? THEMES.charcoal;
  const typo = makeTypography(theme);
  const canAddMore = options.canAddMore ?? false;

  return h.view
    .style({
      gap: 10,
      backgroundColor: "transparent",
      borderWidth: 0,
      paddingHorizontal: 0,
    })
    .children(
      h.view
        .style({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: "transparent",
          borderWidth: 0,
          paddingHorizontal: 0,
        })
        .children(
          h.text
            .style({ ...typo.sectionTitle })
            .children(`Selected Files (${options.items.length})`),
          canAddMore && options.onAddMore !== undefined
            ? h.view
                .style({
                  minHeight: 36,
                  paddingHorizontal: 12,
                  borderRadius: layout.radiusPill,
                  backgroundColor: theme.colors.accent.soft,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                })
                .prop("role", "button")
                .prop("accessibilityLabel", "Add Files")
                .on("press", options.onAddMore)
                .children(
                  ukitIcon(h, {
                    name: "Plus",
                    size: 14,
                    color: theme.colors.accent.primary,
                  }),
                  h.text
                    .style({
                      ...typo.bodyMuted,
                      color: theme.colors.accent.primary,
                      fontWeight: "600",
                    })
                    .children("Add Files"),
                )
            : null,
        ),
      (
        draggableQueueElement as Native.Element<
          Msg,
          never,
          {
            reorder: { readonly fromIndex: number; readonly toIndex: number };
            remove: { readonly id: string };
          },
          "ukit-draggable-queue"
        >
      )
        .prop("items", options.items)
        .prop("themeId", theme.id)
        .on("reorder", ({ fromIndex, toIndex }) =>
          options.onReorder(fromIndex, toIndex),
        )
        .on("remove", ({ id }) => options.onRemove(id)),
    );
}
