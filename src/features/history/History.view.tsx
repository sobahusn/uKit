import {
  ArrowLeft,
  HardDrive,
  Share2,
  Trash2,
  X,
} from "lucide-react-native";
import React from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProgressBar } from "../../components/ui";
import { colors, formatBytes, layout, typography } from "../../theme/tokens";
import {
  type HistoryEntry,
  HistoryMessage,
  type HistoryMessageType,
  type HistoryModelType,
} from "./History.schema";

export interface HistoryViewProps {
  readonly model: HistoryModelType;
  readonly send: (message: HistoryMessageType) => void;
  readonly onBack: () => void;
}

const CACHE_SOFT_CAP_BYTES = 100 * 1024 * 1024;

function formatTimestamp(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function HistoryView({ model, send, onBack }: HistoryViewProps) {
  const insets = useSafeAreaInsets();
  const storagePercent = Math.min(
    100,
    Math.round((model.cacheSizeBytes / CACHE_SOFT_CAP_BYTES) * 100),
  );

  const renderItem = ({ item }: { readonly item: HistoryEntry }) => (
    <View style={styles.itemCard}>
      <View style={styles.formatBadge}>
        <Text style={styles.formatBadgeText}>{item.extension}</Text>
      </View>

      <View style={styles.itemMeta}>
        <Text
          style={styles.itemName}
          numberOfLines={1}
          ellipsizeMode="middle"
        >
          {item.name}
        </Text>
        <Text style={styles.itemSub}>
          {formatBytes(item.size)} · {formatTimestamp(item.createdAt)}
        </Text>
      </View>

      <Pressable
        onPress={() =>
          send(
            HistoryMessage.ClickedShareEntry({
              uri: item.uri,
              mimeType: item.mimeType,
            }),
          )
        }
        accessibilityRole="button"
        accessibilityLabel={`Bagikan ${item.name}`}
        style={({ pressed }) => [
          styles.iconActionBtn,
          pressed && styles.pressed,
        ]}
      >
        <Share2 size={17} color={colors.accent.primary} />
      </Pressable>

      <Pressable
        onPress={() =>
          send(HistoryMessage.ClickedDeleteEntry({ id: item.id }))
        }
        accessibilityRole="button"
        accessibilityLabel={`Hapus ${item.name}`}
        style={({ pressed }) => [
          styles.iconActionBtn,
          pressed && styles.pressed,
        ]}
      >
        <Trash2 size={17} color={colors.status.danger} />
      </Pressable>
    </View>
  );

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(insets.top, 12),
          paddingBottom: Math.max(insets.bottom, 12),
        },
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            style={({ pressed }) => [
              styles.backBtn,
              pressed && styles.pressed,
            ]}
          >
            <ArrowLeft size={20} color={colors.text.primary} />
          </Pressable>
          <Text style={styles.headerTitle}>Riwayat Lokal</Text>
        </View>

        <Pressable
          onPress={() => send(HistoryMessage.ClickedClearCache())}
          accessibilityRole="button"
          accessibilityLabel="Bersihkan Cache"
          style={({ pressed }) => [
            styles.clearBtn,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.clearBtnText}>Bersihkan Cache</Text>
        </Pressable>
      </View>

      {/* Storage Indicator */}
      <View style={styles.storageCard}>
        <View style={styles.storageHeader}>
          <View style={styles.storageTitleRow}>
            <HardDrive size={15} color={colors.text.secondary} />
            <Text style={styles.storageLabel}>Ruang Cache (ukit_temp/)</Text>
          </View>
          <Text style={styles.storageBytes}>
            {formatBytes(model.cacheSizeBytes)}
          </Text>
        </View>
        <ProgressBar
          progress={storagePercent}
          showPercentage={false}
          height={4}
        />
      </View>

      {/* Error / Notice */}
      {model.errorMessage !== null ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{model.errorMessage}</Text>
          <Pressable
            onPress={() => send(HistoryMessage.DismissedNotice())}
            style={styles.bannerClose}
          >
            <X size={15} color={colors.status.danger} />
          </Pressable>
        </View>
      ) : null}

      {model.noticeMessage !== null ? (
        <View style={styles.noticeBanner}>
          <Text style={styles.noticeText}>{model.noticeMessage}</Text>
          <Pressable
            onPress={() => send(HistoryMessage.DismissedNotice())}
            style={styles.bannerClose}
          >
            <X size={15} color={colors.status.success} />
          </Pressable>
        </View>
      ) : null}

      {/* FlatList of Generated Files */}
      <FlatList
        data={model.entries}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Belum Ada Riwayat Lokal</Text>
            <Text style={styles.emptySubtitle}>
              Berkas yang selesai dikonversi di perangkat akan muncul di sini.
            </Text>
          </View>
        }
      />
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
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
    gap: 8,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  backBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: layout.pillRadius,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...typography.screenTitle,
  },
  clearBtn: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: 12,
    borderRadius: layout.pillRadius,
    backgroundColor: "rgba(248, 113, 113, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(248, 113, 113, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.status.danger,
  },
  pressed: {
    opacity: 0.78,
  },
  storageCard: {
    marginHorizontal: layout.screenPaddingH,
    marginTop: 14,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: layout.cardRadius,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  storageHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  storageTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  storageLabel: {
    ...typography.monoMeta,
    color: colors.text.secondary,
  },
  storageBytes: {
    ...typography.monoMeta,
    color: colors.text.primary,
    fontWeight: "600",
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
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: colors.status.danger,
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
    justifyContent: "space-between",
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    color: colors.status.success,
  },
  bannerClose: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingHorizontal: layout.screenPaddingH,
    paddingTop: 14,
    paddingBottom: 24,
    gap: 8,
    flexGrow: 1,
  },
  itemCard: {
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: layout.cardRadius,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  formatBadge: {
    minWidth: 44,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.bg.elevated,
    alignItems: "center",
    justifyContent: "center",
  },
  formatBadgeText: {
    ...typography.monoMeta,
    fontSize: 11,
    fontWeight: "700",
    color: colors.accent.primary,
  },
  itemMeta: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    ...typography.bodyFileName,
  },
  itemSub: {
    ...typography.monoMeta,
  },
  iconActionBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: layout.pillRadius,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 64,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyTitle: {
    ...typography.sectionLabel,
    color: colors.text.primary,
  },
  emptySubtitle: {
    ...typography.monoMeta,
    textAlign: "center",
    lineHeight: 18,
  },
});
