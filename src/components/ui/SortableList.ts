import { Native } from "@effect/ui-native";
import {
  type AppTheme,
  formatBytes,
  layout,
  makeTypography,
  THEMES,
} from "../../theme/themes";
import { extractExtension, type FileCategory } from "../../utils/mimeDetector";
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

export function m3FileQueue<Msg>(
  h: Native.H<Msg>,
  options: M3FileQueueOptions<Msg>,
) {
  const theme = options.theme ?? THEMES.charcoal;
  const typo = makeTypography(theme);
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
      h.view
        .style({ gap: 8 })
        .children(
          ...options.items.map((item, index) => {
            const ext = (extractExtension(item.name) || item.category).toUpperCase();
            return h.view
              .key(item.id)
              .style({
                backgroundColor: theme.colors.bg.surface,
                borderWidth: layout.borderWidth,
                borderColor: theme.colors.border.subtle,
                borderRadius: layout.radiusMd,
                paddingHorizontal: 12,
                paddingVertical: 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
              })
              .children(
                showReorder
                  ? ukitIcon(h, {
                      name: "GripVertical",
                      size: 16,
                      color: theme.colors.ink.secondary,
                    })
                  : null,
                h.view
                  .style({
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 8,
                    backgroundColor: theme.colors.bg.tonal,
                  })
                  .children(
                    h.text
                      .style({
                        ...typo.monoMeta,
                        fontSize: 10,
                        fontWeight: "700",
                        color: theme.colors.accent.primary,
                      })
                      .children(ext),
                  ),
                h.view
                  .style({ flex: 1, gap: 2 })
                  .children(
                    h.text
                      .style({ ...typo.bodyFileName })
                      .prop("numberOfLines", 1)
                      .prop("ellipsizeMode", "middle")
                      .children(item.name),
                    h.text
                      .style({ ...typo.monoMeta })
                      .children(formatBytes(item.size)),
                  ),
                showReorder
                  ? h.view
                      .style({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                      })
                      .children(
                        index > 0
                          ? h.view
                              .style({
                                minWidth: 34,
                                minHeight: 34,
                                borderRadius: 10,
                                backgroundColor: theme.colors.bg.elevated,
                                alignItems: "center",
                                justifyContent: "center",
                              })
                              .prop("role", "button")
                              .prop("accessibilityLabel", `Move ${item.name} up`)
                              .on("press", options.onReorder(index, index - 1))
                              .children(
                                ukitIcon(h, {
                                  name: "ArrowUp",
                                  size: 15,
                                  color: theme.colors.ink.primary,
                                }),
                              )
                          : null,
                        index < options.items.length - 1
                          ? h.view
                              .style({
                                minWidth: 34,
                                minHeight: 34,
                                borderRadius: 10,
                                backgroundColor: theme.colors.bg.elevated,
                                alignItems: "center",
                                justifyContent: "center",
                              })
                              .prop("role", "button")
                              .prop("accessibilityLabel", `Move ${item.name} down`)
                              .on("press", options.onReorder(index, index + 1))
                              .children(
                                ukitIcon(h, {
                                  name: "ArrowDown",
                                  size: 15,
                                  color: theme.colors.ink.primary,
                                }),
                              )
                          : null,
                      )
                  : null,
                h.view
                  .style({
                    minWidth: 34,
                    minHeight: 34,
                    borderRadius: 10,
                    backgroundColor: theme.colors.status.dangerSoft,
                    alignItems: "center",
                    justifyContent: "center",
                  })
                  .prop("role", "button")
                  .prop("accessibilityLabel", `Remove ${item.name}`)
                  .on("press", options.onRemove(item.id))
                  .children(
                    ukitIcon(h, {
                      name: "Trash2",
                      size: 15,
                      color: theme.colors.status.danger,
                    }),
                  ),
              );
          }),
        ),
    );
}
