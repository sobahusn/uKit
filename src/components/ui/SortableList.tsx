import {
  ArrowDown,
  ArrowUp,
  FileCode2,
  FileText,
  GripVertical,
  Image as ImageIcon,
  Plus,
  X,
} from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, formatBytes, layout, typography } from "../../theme/tokens";
import type { FileCategory } from "../../utils/mimeDetector";

export interface SortableFileItem {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly category: FileCategory;
}

export interface SortableFileListProps {
  readonly items: readonly SortableFileItem[];
  readonly onRemove: (id: string) => void;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onAddMore?: (() => void) | undefined;
  readonly canAddMore?: boolean | undefined;
}

function renderCategoryIcon(category: FileCategory) {
  switch (category) {
    case "image":
      return <ImageIcon size={18} color={colors.accent.primary} />;
    case "markup":
      return <FileCode2 size={18} color={colors.accent.primary} />;
    default:
      return <FileText size={18} color={colors.accent.primary} />;
  }
}

export function SortableFileList({
  items,
  onRemove,
  onReorder,
  onAddMore,
  canAddMore = false,
}: SortableFileListProps) {
  const showReorder = items.length > 1;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>
          Berkas Terpilih ({items.length})
        </Text>
        {canAddMore && onAddMore !== undefined ? (
          <Pressable
            onPress={onAddMore}
            accessibilityRole="button"
            accessibilityLabel="Tambah berkas"
            style={({ pressed }) => [
              styles.addButton,
              pressed && styles.pressed,
            ]}
          >
            <Plus size={14} color={colors.accent.primary} />
            <Text style={styles.addLabel}>Tambah</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.list}>
        {items.map((item, index) => (
          <View key={item.id} style={styles.row}>
            {showReorder ? (
              <View style={styles.dragHandle}>
                <GripVertical size={16} color={colors.text.secondary} />
              </View>
            ) : null}

            <View style={styles.iconBox}>
              {renderCategoryIcon(item.category)}
            </View>

            <View style={styles.infoBox}>
              <Text
                style={styles.fileName}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {item.name}
              </Text>
              <Text style={styles.metaText}>{formatBytes(item.size)}</Text>
            </View>

            {showReorder ? (
              <View style={styles.moveGroup}>
                <Pressable
                  onPress={() => onReorder(index, index - 1)}
                  disabled={index === 0}
                  accessibilityRole="button"
                  accessibilityLabel={`Geser ${item.name} ke atas`}
                  style={({ pressed }) => [
                    styles.iconButton,
                    index === 0 && styles.disabledButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <ArrowUp size={15} color={colors.text.secondary} />
                </Pressable>
                <Pressable
                  onPress={() => onReorder(index, index + 1)}
                  disabled={index === items.length - 1}
                  accessibilityRole="button"
                  accessibilityLabel={`Geser ${item.name} ke bawah`}
                  style={({ pressed }) => [
                    styles.iconButton,
                    index === items.length - 1 && styles.disabledButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <ArrowDown size={15} color={colors.text.secondary} />
                </Pressable>
              </View>
            ) : null}

            <Pressable
              onPress={() => onRemove(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`Hapus ${item.name}`}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && styles.pressed,
              ]}
            >
              <X size={16} color={colors.text.secondary} />
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    ...typography.sectionLabel,
    color: colors.text.primary,
  },
  addButton: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: 12,
    borderRadius: layout.pillRadius,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  addLabel: {
    ...typography.sectionLabel,
    fontSize: 13,
    color: colors.accent.primary,
  },
  list: {
    gap: 8,
  },
  row: {
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: layout.cardRadius,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dragHandle: {
    width: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: colors.bg.elevated,
    alignItems: "center",
    justifyContent: "center",
  },
  infoBox: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    ...typography.bodyFileName,
  },
  metaText: {
    ...typography.monoMeta,
  },
  moveGroup: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: layout.pillRadius,
  },
  disabledButton: {
    opacity: 0.3,
  },
  pressed: {
    opacity: 0.72,
  },
});
