import { Native } from "@effect/ui-native";
import { m3Chip } from "../../components/ui";
import { type AppTheme, layout, makeTypography } from "../../theme/themes";
import {
  type OrganizePageItem,
  WorkspaceMessage,
  type WorkspaceMessageType,
  type WorkspaceModelType,
} from "./Workspace.schema";

const organizeGridElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      {
        reorder: { readonly fromIndex: number; readonly toIndex: number };
        togglePage: { readonly pageIndex: number };
        inspectPage: { readonly pageNumber: number };
      },
      "ukit-organize-pdf-grid"
    >("ukit-organize-pdf-grid"),
  { viewName: "RCTView" },
);

function ukitOrganizePdfGrid(
  _h: Native.H<WorkspaceMessageType>,
  options: {
    readonly pages: readonly OrganizePageItem[];
    readonly theme: AppTheme;
    readonly onReorder: (fromIndex: number, toIndex: number) => WorkspaceMessageType;
    readonly onTogglePage: (pageIndex: number) => WorkspaceMessageType;
    readonly onInspectPage: (pageNumber: number) => WorkspaceMessageType;
  },
) {
  return (
    organizeGridElement as Native.Element<
      WorkspaceMessageType,
      never,
      {
        reorder: { readonly fromIndex: number; readonly toIndex: number };
        togglePage: { readonly pageIndex: number };
        inspectPage: { readonly pageNumber: number };
      },
      "ukit-organize-pdf-grid"
    >
  )
    .prop("pages", options.pages)
    .prop("theme", options.theme)
    .on("reorder", (event) =>
      options.onReorder(event.fromIndex, event.toIndex),
    )
    .on("togglePage", (event) =>
      options.onTogglePage(event.pageIndex),
    )
    .on("inspectPage", (event) =>
      options.onInspectPage(event.pageNumber),
    );
}

export function renderOrganizePdfControls(
  h: Native.H<WorkspaceMessageType>,
  model: WorkspaceModelType,
  theme: AppTheme,
) {
  const typo = makeTypography(theme);
  const totalCount = model.organizePages.length;
  const keptCount = model.organizePages.filter((p) => p.kept).length;
  const firstRenderError =
    model.organizePages.find((p) => p.renderError)?.renderError ?? null;

  return h.view
    .style({ gap: 12 })
    .children(
      h.view
        .style({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        })
        .children(
          h.text
            .style({ ...typo.tileLabel })
            .children("Organize Pages"),
          totalCount > 0
            ? h.view
                .style({
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: layout.radiusPill,
                  backgroundColor: theme.colors.bg.tonal,
                })
                .children(
                  h.text
                    .style({
                      ...typo.monoMeta,
                      fontSize: 11,
                      fontWeight: "700",
                      color: theme.colors.accent.primary,
                    })
                    .children(`${keptCount} of ${totalCount} kept`),
                )
            : null,
        ),

      h.text
        .style({ ...typo.bodyMuted })
        .children("Organize the pages by dragging and dropping"),

      firstRenderError !== null
        ? h.text
            .style({
              ...typo.monoMeta,
              fontSize: 11,
              color: theme.colors.status.danger,
            })
            .children(firstRenderError)
        : null,

      // Quick Actions
      h.view
        .style({
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
        })
        .children(
          m3Chip(h, {
            label: "Select All",
            compact: true,
            theme,
            onPress: WorkspaceMessage.ClickedOrganizeSelectAll(),
          }),
          m3Chip(h, {
            label: "Reset Order",
            compact: true,
            theme,
            onPress: WorkspaceMessage.ClickedOrganizeResetOrder(),
          }),
          m3Chip(h, {
            label: "Delete Selected",
            compact: true,
            theme,
            onPress: WorkspaceMessage.ClickedOrganizeDeleteSelected(),
          }),
        ),

      totalCount === 0
        ? h.view
            .style({
              paddingVertical: 24,
              alignItems: "center",
              justifyContent: "center",
            })
            .children(
              h.text
                .style({ ...typo.bodyMuted })
                .children("Loading PDF pages..."),
            )
        : ukitOrganizePdfGrid(h, {
            pages: model.organizePages,
            theme,
            onReorder: (fromIndex, toIndex) =>
              WorkspaceMessage.ReorderedOrganizePages({ fromIndex, toIndex }),
            onTogglePage: (pageIndex) =>
              WorkspaceMessage.ToggledOrganizePage({ pageIndex }),
            onInspectPage: (pageNumber) =>
              WorkspaceMessage.InspectedPdfPage({ pageNumber }),
          }),
    );
}
