import { Native } from "@effect/ui-native";
import { colors, formatBytes, layout, typography } from "../../theme/tokens";
import { extractExtension, type FileCategory } from "../../utils/mimeDetector";
import { ukitIcon } from "./Icon";

export interface SortableFileItem {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly category: FileCategory;
}

export interface BrutalistFileQueueOptions<Msg> {
  readonly items: readonly SortableFileItem[];
  readonly onRemove: (id: string) => Msg;
  readonly onReorder: (fromIndex: number, toIndex: number) => Msg;
  readonly onAddMore?: Msg | undefined;
  readonly canAddMore?: boolean | undefined;
}

export function brutalistFileQueue<Msg>(
  h: Native.H<Msg>,
  options: BrutalistFileQueueOptions<Msg>,
) {
  const showReorder = options.items.length > 1;
  const canAddMore = options.canAddMore ?? false;

  return h.view
    .style({ gap: 10 })
    .children(
      h.view
        .style({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        })
        .children(
          h.text
            .style({ ...typography.screenTitle, fontSize: 13 })
            .children(`FILE QUEUE (${options.items.length})`),
          canAddMore && options.onAddMore !== undefined
            ? h.view
                .style({
                  minHeight: layout.minTouchTarget,
                  paddingHorizontal: 12,
                  borderRadius: layout.radiusSm,
                  borderWidth: layout.borderWidth,
                  borderColor: colors.border.hard,
                  backgroundColor: colors.bg.surface,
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
                    color: colors.accent.primary,
                  }),
                  h.text
                    .style({
                      ...typography.monoMeta,
                      color: colors.accent.primary,
                      fontWeight: "700",
                    })
                    .children("+ Add Files"),
                )
            : null,
        ),
      h.view
        .style({ gap: 8 })
        .children(
          ...options.items.map((item, index) => {
            const ext = (extractExtension(item.name) || item.category).toUpperCase();
            return h.view
              .key(item.id)
              .style({
                backgroundColor: colors.bg.surface,
                borderWidth: layout.borderWidth,
                borderColor: colors.border.muted,
                borderRadius: layout.radiusMd,
                paddingHorizontal: 10,
                paddingVertical: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              })
              .children(
                showReorder
                  ? ukitIcon(h, {
                      name: "GripVertical",
                      size: 16,
                      color: colors.ink.secondary,
                    })
                  : null,
                h.view
                  .style({
                    paddingHorizontal: 6,
                    paddingVertical: 4,
                    borderRadius: layout.radiusSm,
                    borderWidth: 1,
                    borderColor: colors.border.hard,
                    backgroundColor: colors.bg.elevated,
                  })
                  .children(
                    h.text
                      .style({
                        ...typography.monoMeta,
                        fontSize: 10,
                        fontWeight: "700",
                        color: colors.accent.primary,
                      })
                      .children(`[${ext}]`),
                  ),
                h.view
                  .style({ flex: 1, gap: 2 })
                  .children(
                    h.text
                      .style({ ...typography.bodyFileName })
                      .prop("numberOfLines", 1)
                      .prop("ellipsizeMode", "middle")
                      .children(item.name),
                    h.text
                      .style({ ...typography.monoMeta })
                      .children(formatBytes(item.size)),
                  ),
                showReorder
                  ? h.view
                      .style({ flexDirection: "row", alignItems: "center" })
                      .children(
                        h.view
                          .style({
                            width: 36,
                            height: layout.minTouchTarget,
                            alignItems: "center",
                            justifyContent: "center",
                            ...(index === 0 ? { opacity: 0.3 } : {}),
                          })
                          .prop("role", "button")
                          .prop("accessibilityLabel", `Move ${item.name} up`)
                          .on("press", () =>
                            index > 0
                              ? options.onReorder(index, index - 1)
                              : undefined,
                          )
                          .children(
                            ukitIcon(h, {
                              name: "ArrowUp",
                              size: 15,
                              color: colors.ink.secondary,
                            }),
                          ),
                        h.view
                          .style({
                            width: 36,
                            height: layout.minTouchTarget,
                            alignItems: "center",
                            justifyContent: "center",
                            ...(index === options.items.length - 1
                              ? { opacity: 0.3 }
                              : {}),
                          })
                          .prop("role", "button")
                          .prop("accessibilityLabel", `Move ${item.name} down`)
                          .on("press", () =>
                            index < options.items.length - 1
                              ? options.onReorder(index, index + 1)
                              : undefined,
                          )
                          .children(
                            ukitIcon(h, {
                              name: "ArrowDown",
                              size: 15,
                              color: colors.ink.secondary,
                            }),
                          ),
                      )
                  : null,
                h.view
                  .style({
                    width: layout.minTouchTarget,
                    height: layout.minTouchTarget,
                    alignItems: "center",
                    justifyContent: "center",
                  })
                  .prop("role", "button")
                  .prop("accessibilityLabel", `Remove ${item.name}`)
                  .on("press", options.onRemove(item.id))
                  .children(
                    ukitIcon(h, {
                      name: "X",
                      size: 16,
                      color: colors.ink.secondary,
                    }),
                  ),
              );
          }),
        ),
    );
}
