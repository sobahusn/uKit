import { Trash2 } from "lucide-react-native";
import React from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { triggerLightHaptic } from "../../core/Haptics";

export interface ConfirmDeleteDialogHostProps {
  readonly visible: boolean;
  readonly title: string;
  readonly message: string;
  readonly confirmLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  readonly surfaceHighColor: string;
  readonly outlineColor: string;
  readonly tonalColor: string;
  readonly inkPrimaryColor: string;
  readonly inkSecondaryColor: string;
  readonly dangerColor: string;
  readonly dangerSoftColor: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * Clean theme-matched Material Design 3 Yes / Cancel confirmation dialog.
 */
export function ConfirmDeleteDialogHost({
  visible,
  title,
  message,
  confirmLabel = "Yes",
  cancelLabel = "Cancel",
  surfaceHighColor,
  outlineColor,
  tonalColor,
  inkPrimaryColor,
  inkSecondaryColor,
  dangerColor,
  dangerSoftColor,
  onConfirm,
  onCancel,
}: ConfirmDeleteDialogHostProps) {
  const { width: windowWidth } = useWindowDimensions();
  const dialogMaxWidth = Math.min(400, Math.max(280, windowWidth - 48));

  if (!visible) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Pressable
        style={styles.backdrop}
        accessibilityRole="button"
        accessibilityLabel="Dismiss dialog"
        onPress={() => {
          void triggerLightHaptic();
          onCancel();
        }}
      >
        <Pressable
          style={[
            styles.card,
            {
              maxWidth: dialogMaxWidth,
              backgroundColor: surfaceHighColor,
              borderColor: outlineColor,
            },
          ]}
          onPress={() => {}}
        >
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: dangerSoftColor },
            ]}
          >
            <Trash2 size={20} color={dangerColor} strokeWidth={2} />
          </View>

          <Text style={[styles.title, { color: inkPrimaryColor }]}>
            {title}
          </Text>

          <Text style={[styles.message, { color: inkSecondaryColor }]}>
            {message}
          </Text>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={cancelLabel}
              onPress={() => {
                void triggerLightHaptic();
                onCancel();
              }}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: tonalColor,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text style={[styles.buttonLabel, { color: inkPrimaryColor }]}>
                {cancelLabel}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              onPress={() => {
                void triggerLightHaptic();
                onConfirm();
              }}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: dangerColor,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={[styles.buttonLabel, { color: "#FFFFFF" }]}>
                {confirmLabel}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.54)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    gap: 10,
    alignItems: "center",
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  message: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: "center",
    marginBottom: 6,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    width: "100%",
    marginTop: 4,
  },
  button: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
});
