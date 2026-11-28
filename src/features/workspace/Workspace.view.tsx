import {
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Share2,
  X,
} from "lucide-react-native";
import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ActionPill,
  ProgressBar,
  QualitySlider,
  SortableFileList,
  UkitButton,
} from "../../components/ui";
import {
  colors,
  formatBytes,
  formatSizeDeltaPercent,
  layout,
  typography,
} from "../../theme/tokens";
import type { UkitActionId } from "../../utils/mimeDetector";
import {
  WorkspaceMessage,
  type WorkspaceMessageType,
  type WorkspaceModelType,
} from "./Workspace.schema";

export interface WorkspaceViewProps {
  readonly model: WorkspaceModelType;
  readonly send: (message: WorkspaceMessageType) => void;
  readonly onOpenHistory: () => void;
}

const ACTION_LABELS: Readonly<Record<UkitActionId, string>> = {
  "pdf-merge": "Gabung PDF",
  "pdf-split": "Pisah Halaman",
  "pdf-rotate": "Putar",
  "pdf-to-images": "PDF ke Gambar",
  "images-to-pdf": "Gambar ke PDF",
  "image-compress": "Kompres",
  "image-convert": "Ubah Format",
  "image-resize-crop": "Ukuran & Potong",
  "markup-to-pdf": "Markup ke PDF",
};

const COMPRESS_PRESETS = [
  { label: "Kecil 40%", value: 40 },
  { label: "Seimbang 70%", value: 70 },
  { label: "Tinggi 85%", value: 85 },
] as const;

export function WorkspaceView({
  model,
  send,
  onOpenHistory,
}: WorkspaceViewProps) {
  const insets = useSafeAreaInsets();
  const primaryCategory = model.files[0]?.category;
  const canAddMore =
    primaryCategory === "pdf" || primaryCategory === "image";

  const handleAddMore = () => {
    if (primaryCategory === "image") {
      send(WorkspaceMessage.ClickedPickImages({ append: true }));
    } else {
      send(WorkspaceMessage.ClickedPickDocuments({ append: true }));
    }
  };

  return (
    <View
      style={[
        styles.screen,
        { paddingTop: Math.max(insets.top, 12) },
      ]}
    >
      {/* Top Header Bar */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Text style={styles.wordmark}>uKit</Text>
          <View style={styles.offlineBadge}>
            <Text style={styles.offlineText}>OFFLINE</Text>
          </View>
        </View>
        <Pressable
          onPress={onOpenHistory}
          accessibilityRole="button"
          accessibilityLabel="Buka Riwayat Lokal"
          style={({ pressed }) => [
            styles.headerIconBtn,
            pressed && styles.pressed,
          ]}
        >
          <Clock size={20} color={colors.text.primary} />
        </Pressable>
      </View>

      {/* Error / Notice Banner */}
      {model.errorMessage !== null ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{model.errorMessage}</Text>
          <Pressable
            onPress={() => send(WorkspaceMessage.DismissedError())}
            accessibilityRole="button"
            accessibilityLabel="Tutup pesan kesalahan"
            style={styles.bannerClose}
          >
            <X size={16} color={colors.status.danger} />
          </Pressable>
        </View>
      ) : null}

      {model.statusNotice !== null ? (
        <View style={styles.noticeBanner}>
          <CheckCircle2 size={16} color={colors.status.success} />
          <Text style={styles.noticeText}>{model.statusNotice}</Text>
        </View>
      ) : null}

      {/* Main Content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: model.status === "configuring" ? 104 : 28 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {model.status === "idle" ? (
          <View style={styles.idleContainer}>
            <Pressable
              onPress={() =>
                send(WorkspaceMessage.ClickedPickDocuments({ append: false }))
              }
              accessibilityRole="button"
              accessibilityLabel="Pilih Dokumen atau Gambar"
              style={({ pressed }) => [
                styles.dropzone,
                pressed && styles.dropzonePressed,
              ]}
            >
              <View style={styles.dropzoneIconWrap}>
                <FilePlus2 size={32} color={colors.accent.primary} />
              </View>
              <Text style={styles.dropzoneTitle}>
                Pilih Dokumen atau Gambar
              </Text>
              <Text style={styles.dropzoneSubtitle}>
                PDF, JPG, PNG, WEBP, atau Markdown
              </Text>
            </Pressable>

            <View style={styles.quickTriggers}>
              <UkitButton
                label="Jelajahi Berkas"
                variant="secondary"
                icon={<FolderOpen size={17} color={colors.text.primary} />}
                onPress={() =>
                  send(WorkspaceMessage.ClickedPickDocuments({ append: false }))
                }
                style={styles.quickBtn}
              />
              <UkitButton
                label="Galeri Foto"
                variant="secondary"
                icon={<ImageIcon size={17} color={colors.accent.primary} />}
                onPress={() =>
                  send(WorkspaceMessage.ClickedPickImages({ append: false }))
                }
                style={styles.quickBtn}
              />
            </View>
          </View>
        ) : null}

        {model.status === "configuring" ? (
          <View style={styles.configuringContainer}>
            <SortableFileList
              items={model.files}
              onRemove={(id) => send(WorkspaceMessage.RemovedFile({ id }))}
              onReorder={(fromIndex, toIndex) =>
                send(WorkspaceMessage.ReorderedFiles({ fromIndex, toIndex }))
              }
              canAddMore={canAddMore}
              onAddMore={handleAddMore}
            />

            {/* Contextual Action Pills */}
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionLabel}>Pilih Aksi</Text>
              <View style={styles.actionsWrap}>
                {model.availableActions.map((actionId) => (
                  <ActionPill
                    key={actionId}
                    label={ACTION_LABELS[actionId]}
                    active={model.selectedAction === actionId}
                    onPress={() =>
                      send(WorkspaceMessage.SelectedAction({ action: actionId }))
                    }
                  />
                ))}
              </View>
            </View>

            {/* Dynamic Parameter Controls */}
            {model.selectedAction !== null ? (
              <View style={styles.paramsCard}>
                {renderDynamicParams(model, send)}
              </View>
            ) : null}
          </View>
        ) : null}

        {model.status === "processing" ? (
          <View style={styles.processingCard}>
            <Text style={styles.processingTitle}>Memproses di Perangkat</Text>
            <ProgressBar
              progress={model.progressPercent}
              label={model.activeFileName}
            />
            <Text style={styles.processingHint}>
              Seluruh konversi berjalan lokal tanpa koneksi internet.
            </Text>
            <UkitButton
              label="Batal"
              variant="ghost"
              onPress={() =>
                send(WorkspaceMessage.ClickedCancelProcessing())
              }
            />
          </View>
        ) : null}

        {model.status === "completed" ? (
          <CompletedSection model={model} send={send} />
        ) : null}
      </ScrollView>

      {/* Bottom Sticky CTA for Configuring State */}
      {model.status === "configuring" ? (
        <View
          style={[
            styles.stickyFooter,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <UkitButton
            label="Proses Berkas"
            variant="primary"
            fullWidth
            disabled={model.selectedAction === null}
            onPress={() => send(WorkspaceMessage.ClickedProcess())}
          />
        </View>
      ) : null}
    </View>
  );
}

function renderDynamicParams(
  model: WorkspaceModelType,
  send: (message: WorkspaceMessageType) => void,
) {
  switch (model.selectedAction) {
    case "image-compress":
      return (
        <QualitySlider
          value={model.params.compressQuality}
          min={10}
          max={95}
          presets={COMPRESS_PRESETS}
          onChange={(quality) =>
            send(WorkspaceMessage.UpdatedCompressQuality({ quality }))
          }
        />
      );

    case "image-convert":
      return (
        <View style={styles.paramBlock}>
          <Text style={styles.sectionLabel}>Format Tujuan</Text>
          <View style={styles.segmentedRow}>
            {(
              [
                { id: "jpeg", label: "JPG" },
                { id: "png", label: "PNG" },
                { id: "webp", label: "WEBP" },
              ] as const
            ).map((opt) => (
              <ActionPill
                key={opt.id}
                label={opt.label}
                active={model.params.convertFormat === opt.id}
                onPress={() =>
                  send(
                    WorkspaceMessage.SelectedConvertFormat({ format: opt.id }),
                  )
                }
              />
            ))}
          </View>
        </View>
      );

    case "pdf-split":
      return (
        <View style={styles.paramBlock}>
          <View style={styles.paramHeader}>
            <Text style={styles.sectionLabel}>Rentang Halaman</Text>
            <Text style={styles.monoHint}>1-based index</Text>
          </View>
          <TextInput
            value={model.params.splitPageRange}
            onChangeText={(range) =>
              send(WorkspaceMessage.UpdatedSplitPageRange({ range }))
            }
            placeholder="Contoh: 1-3, 5"
            placeholderTextColor={colors.text.secondary}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.monoInput}
          />
          <Text style={styles.helperCaption}>
            Pisahkan dengan koma atau tanda hubung untuk mengekstrak halaman
            tertentu.
          </Text>
        </View>
      );

    case "pdf-rotate":
      return (
        <View style={styles.paramBlock}>
          <Text style={styles.sectionLabel}>Sudut Rotasi</Text>
          <View style={styles.segmentedRow}>
            {([90, 180, 270] as const).map((angle) => (
              <ActionPill
                key={angle}
                label={`${angle}°`}
                active={model.params.rotateAngle === angle}
                onPress={() =>
                  send(WorkspaceMessage.SelectedRotateAngle({ angle }))
                }
              />
            ))}
          </View>
        </View>
      );

    case "pdf-to-images":
      return (
        <View style={styles.paramBlock}>
          <Text style={styles.sectionLabel}>Format Gambar</Text>
          <View style={styles.segmentedRow}>
            {(
              [
                { id: "jpeg", label: "JPG" },
                { id: "png", label: "PNG" },
              ] as const
            ).map((opt) => (
              <ActionPill
                key={opt.id}
                label={opt.label}
                active={model.params.pdfToImagesFormat === opt.id}
                onPress={() =>
                  send(
                    WorkspaceMessage.SelectedPdfToImagesFormat({
                      format: opt.id,
                    }),
                  )
                }
              />
            ))}
          </View>
        </View>
      );

    case "images-to-pdf":
      return (
        <View style={styles.paramBlock}>
          <Text style={styles.sectionLabel}>Ukuran Halaman PDF</Text>
          <View style={styles.segmentedRow}>
            {(
              [
                { id: "Fit", label: "Fit Gambar" },
                { id: "A4", label: "A4" },
                { id: "Letter", label: "Letter" },
              ] as const
            ).map((opt) => (
              <ActionPill
                key={opt.id}
                label={opt.label}
                active={model.params.pdfPageSize === opt.id}
                onPress={() =>
                  send(
                    WorkspaceMessage.SelectedPdfPageSize({ pageSize: opt.id }),
                  )
                }
              />
            ))}
          </View>
        </View>
      );

    case "image-resize-crop":
      return (
        <View style={styles.paramBlock}>
          <Text style={styles.sectionLabel}>Rasio Potong (Crop)</Text>
          <View style={styles.segmentedRow}>
            {(
              [
                { id: "free", label: "Free" },
                { id: "1:1", label: "1:1" },
                { id: "4:3", label: "4:3" },
                { id: "16:9", label: "16:9" },
              ] as const
            ).map((opt) => (
              <ActionPill
                key={opt.id}
                label={opt.label}
                active={model.params.cropAspect === opt.id}
                onPress={() =>
                  send(WorkspaceMessage.SelectedCropAspect({ aspect: opt.id }))
                }
              />
            ))}
          </View>
          <Text style={[styles.sectionLabel, { marginTop: 6 }]}>
            Lebar Maksimum (px, opsional)
          </Text>
          <TextInput
            value={model.params.resizeWidth}
            onChangeText={(width) =>
              send(WorkspaceMessage.UpdatedResizeWidth({ width }))
            }
            placeholder="Contoh: 1280"
            placeholderTextColor={colors.text.secondary}
            keyboardType="number-pad"
            style={styles.monoInput}
          />
        </View>
      );

    case "pdf-merge":
      return (
        <View style={styles.paramBlock}>
          <Text style={styles.sectionLabel}>Urutan Penggabungan</Text>
          <Text style={styles.helperCaption}>
            Gunakan tombol panah pada daftar berkas di atas untuk mengatur
            urutan halaman PDF gabungan.
          </Text>
        </View>
      );

    case "markup-to-pdf":
      return (
        <View style={styles.paramBlock}>
          <Text style={styles.sectionLabel}>Cetak Dokumen Lokal</Text>
          <Text style={styles.helperCaption}>
            Berkas Markdown atau HTML akan dirender offline menjadi dokumen PDF
            siap cetak.
          </Text>
        </View>
      );

    case null:
      return null;
  }
}

function CompletedSection({
  model,
  send,
}: {
  readonly model: WorkspaceModelType;
  readonly send: (message: WorkspaceMessageType) => void;
}) {
  const delta = formatSizeDeltaPercent(
    model.totalInputBytes,
    model.totalOutputBytes,
  );
  const primaryOutput = model.outputs[0];

  return (
    <View style={styles.completedContainer}>
      {/* Summary Card */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryTopRow}>
          <View style={styles.summaryStatusRow}>
            <CheckCircle2 size={18} color={colors.status.success} />
            <Text style={styles.summaryTitle}>Selesai Diproses</Text>
          </View>
          <View
            style={[
              styles.deltaPill,
              delta.isReduced ? styles.deltaPositive : styles.deltaNeutral,
            ]}
          >
            <Text
              style={[
                styles.deltaText,
                delta.isReduced
                  ? styles.deltaTextPositive
                  : styles.deltaTextNeutral,
              ]}
            >
              {delta.label}
            </Text>
          </View>
        </View>

        <Text style={styles.sizeComparison}>
          {formatBytes(model.totalInputBytes)} →{" "}
          {formatBytes(model.totalOutputBytes)}
        </Text>

        {primaryOutput !== undefined ? (
          <Text
            style={styles.outputPrimaryName}
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {model.outputs.length > 1
              ? `${model.outputs.length} berkas dihasilkan (${primaryOutput.name})`
              : primaryOutput.name}
          </Text>
        ) : null}
      </View>

      {/* Multi-output individual actions when > 1 */}
      {model.outputs.length > 1 ? (
        <View style={styles.multiOutputList}>
          {model.outputs.map((out) => (
            <View key={out.id} style={styles.outputItemRow}>
              <View style={styles.outputItemInfo}>
                <Text
                  style={styles.outputItemName}
                  numberOfLines={1}
                  ellipsizeMode="middle"
                >
                  {out.name}
                </Text>
                <Text style={styles.monoHint}>{formatBytes(out.size)}</Text>
              </View>
              <Pressable
                onPress={() =>
                  send(
                    WorkspaceMessage.ClickedShareOutput({
                      uri: out.uri,
                      mimeType: out.mimeType,
                    }),
                  )
                }
                accessibilityRole="button"
                accessibilityLabel={`Bagikan ${out.name}`}
                style={styles.outputIconBtn}
              >
                <Share2 size={17} color={colors.accent.primary} />
              </Pressable>
              <Pressable
                onPress={() =>
                  send(
                    WorkspaceMessage.ClickedSaveOutput({
                      id: out.id,
                      uri: out.uri,
                      name: out.name,
                    }),
                  )
                }
                accessibilityRole="button"
                accessibilityLabel={`Simpan ${out.name}`}
                style={styles.outputIconBtn}
              >
                <Download
                  size={17}
                  color={
                    out.savedUri !== null
                      ? colors.status.success
                      : colors.text.primary
                  }
                />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {/* Primary / Secondary / Ghost Actions */}
      {primaryOutput !== undefined ? (
        <View style={styles.completedActions}>
          <UkitButton
            label="Bagikan"
            variant="primary"
            fullWidth
            icon={<Share2 size={17} color={colors.bg.canvas} />}
            onPress={() =>
              send(
                WorkspaceMessage.ClickedShareOutput({
                  uri: primaryOutput.uri,
                  mimeType: primaryOutput.mimeType,
                }),
              )
            }
          />
          <UkitButton
            label={
              primaryOutput.savedUri !== null
                ? "Tersimpan di Perangkat"
                : "Simpan ke Perangkat"
            }
            variant="secondary"
            fullWidth
            icon={
              <Download
                size={17}
                color={
                  primaryOutput.savedUri !== null
                    ? colors.status.success
                    : colors.text.primary
                }
              />
            }
            onPress={() =>
              send(
                WorkspaceMessage.ClickedSaveOutput({
                  id: primaryOutput.id,
                  uri: primaryOutput.uri,
                  name: primaryOutput.name,
                }),
              )
            }
          />
          <UkitButton
            label="Proses Berkas Lain"
            variant="ghost"
            fullWidth
            onPress={() => send(WorkspaceMessage.ClickedReset())}
          />
        </View>
      ) : (
        <UkitButton
          label="Proses Berkas Lain"
          variant="ghost"
          fullWidth
          onPress={() => send(WorkspaceMessage.ClickedReset())}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg.canvas,
  },
  header: {
    paddingHorizontal: layout.screenPaddingH,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  wordmark: {
    ...typography.screenTitle,
  },
  offlineBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  offlineText: {
    ...typography.monoMeta,
    fontSize: 10,
    letterSpacing: 0.8,
    color: colors.text.secondary,
  },
  headerIconBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: layout.pillRadius,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.78,
  },
  errorBanner: {
    marginHorizontal: layout.screenPaddingH,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: layout.pillRadius,
    backgroundColor: "rgba(248, 113, 113, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(248, 113, 113, 0.4)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: colors.status.danger,
  },
  bannerClose: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeBanner: {
    marginHorizontal: layout.screenPaddingH,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: layout.pillRadius,
    backgroundColor: "rgba(74, 222, 128, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(74, 222, 128, 0.35)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    color: colors.status.success,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: layout.screenPaddingH,
    paddingTop: 20,
    gap: 20,
  },
  idleContainer: {
    gap: 16,
  },
  dropzone: {
    height: 240,
    borderRadius: layout.cardRadius,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.border.subtle,
    backgroundColor: colors.bg.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 10,
  },
  dropzonePressed: {
    backgroundColor: colors.bg.elevated,
  },
  dropzoneIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.bg.elevated,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  dropzoneTitle: {
    ...typography.sectionLabel,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  dropzoneSubtitle: {
    ...typography.monoMeta,
    textAlign: "center",
  },
  quickTriggers: {
    flexDirection: "row",
    gap: 10,
  },
  quickBtn: {
    flex: 1,
  },
  configuringContainer: {
    gap: 20,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionLabel: {
    ...typography.sectionLabel,
  },
  actionsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  paramsCard: {
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: layout.cardRadius,
    padding: 16,
  },
  paramBlock: {
    gap: 10,
  },
  paramHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  segmentedRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  monoInput: {
    ...typography.monoMeta,
    fontSize: 14,
    color: colors.text.primary,
    backgroundColor: colors.bg.elevated,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: layout.pillRadius,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: 14,
  },
  monoHint: {
    ...typography.monoMeta,
  },
  helperCaption: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.text.secondary,
  },
  stickyFooter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: layout.screenPaddingH,
    paddingTop: 12,
    backgroundColor: colors.bg.canvas,
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
  },
  processingCard: {
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: layout.cardRadius,
    padding: 20,
    gap: 16,
    alignItems: "center",
  },
  processingTitle: {
    ...typography.sectionLabel,
    fontSize: 16,
    fontWeight: "600",
    alignSelf: "flex-start",
  },
  processingHint: {
    ...typography.monoMeta,
    alignSelf: "flex-start",
  },
  completedContainer: {
    gap: 16,
  },
  summaryCard: {
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: layout.cardRadius,
    padding: 18,
    gap: 10,
  },
  summaryTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  summaryStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  summaryTitle: {
    ...typography.sectionLabel,
    fontWeight: "600",
  },
  deltaPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  deltaPositive: {
    backgroundColor: "rgba(74, 222, 128, 0.14)",
  },
  deltaNeutral: {
    backgroundColor: colors.bg.elevated,
  },
  deltaText: {
    ...typography.monoMeta,
    fontWeight: "700",
  },
  deltaTextPositive: {
    color: colors.status.success,
  },
  deltaTextNeutral: {
    color: colors.text.secondary,
  },
  sizeComparison: {
    ...typography.monoMeta,
    fontSize: 18,
    fontWeight: "700",
    color: colors.text.primary,
  },
  outputPrimaryName: {
    ...typography.bodyFileName,
    color: colors.text.secondary,
  },
  multiOutputList: {
    gap: 8,
  },
  outputItemRow: {
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: layout.cardRadius,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  outputItemInfo: {
    flex: 1,
    gap: 2,
  },
  outputItemName: {
    ...typography.bodyFileName,
  },
  outputIconBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: layout.pillRadius,
  },
  completedActions: {
    gap: 10,
  },
});
