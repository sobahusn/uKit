import * as Linking from "expo-linking";
import { Coffee, Heart } from "lucide-react-native";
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
import {
  SOCIABUZZ_SUPPORT_URL,
  TRAKTEER_SUPPORT_URL,
} from "../../core/storage/supportMilestone";
import { type AppTheme } from "../../theme/themes";

export interface SupportMilestoneModalProps {
  readonly visible: boolean;
  readonly count: number;
  readonly theme: AppTheme;
  readonly onDismiss: () => void;
}

/**
 * Polite, non-blocking M3 dialog shown every 5th successful offline conversion
 * offering quick creator support links (Trakteer & SociaBuzz).
 */
export const SupportMilestoneModal = React.memo(function SupportMilestoneModal({
  visible,
  count,
  theme,
  onDismiss,
}: SupportMilestoneModalProps) {
  const { width: windowWidth } = useWindowDimensions();
  const maxWidth = Math.min(380, Math.max(280, windowWidth - 48));

  if (!visible) {
    return null;
  }

  const openUrl = (url: string) => {
    void triggerLightHaptic();
    onDismiss();
    void Linking.openURL(url).catch(() => {});
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <Pressable
        style={styles.backdrop}
        accessibilityRole="button"
        accessibilityLabel="Dismiss support prompt"
        onPress={() => {
          void triggerLightHaptic();
          onDismiss();
        }}
      >
        <Pressable
          style={[
            styles.card,
            {
              maxWidth,
              backgroundColor: theme.colors.bg.elevated,
              borderColor: theme.colors.border.subtle,
            },
          ]}
          onPress={() => {}}
        >
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: theme.colors.accent.soft },
            ]}
          >
            <Heart
              size={22}
              color={theme.colors.accent.primary}
              strokeWidth={2}
            />
          </View>

          <Text style={[styles.title, { color: theme.colors.ink.primary }]}>
            Enjoying uKit?
          </Text>

          <Text
            style={[styles.subtitle, { color: theme.colors.ink.secondary }]}
          >
            {`You've processed ${count} files 100% offline. Consider supporting indie development!`}
          </Text>

          <View style={styles.supportRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Support on Trakteer"
              onPress={() => openUrl(TRAKTEER_SUPPORT_URL)}
              style={({ pressed }) => [
                styles.supportButton,
                {
                  backgroundColor: theme.colors.accent.primary,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Coffee
                size={15}
                color={theme.colors.accent.ink}
                strokeWidth={2.2}
              />
              <Text
                style={[styles.supportLabel, { color: theme.colors.accent.ink }]}
              >
                Trakteer
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Support on SociaBuzz"
              onPress={() => openUrl(SOCIABUZZ_SUPPORT_URL)}
              style={({ pressed }) => [
                styles.supportButton,
                {
                  backgroundColor: theme.colors.bg.tonal,
                  borderColor: theme.colors.border.subtle,
                  borderWidth: 1,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Heart
                size={15}
                color={theme.colors.accent.primary}
                strokeWidth={2.2}
              />
              <Text
                style={[styles.supportLabel, { color: theme.colors.ink.primary }]}
              >
                SociaBuzz
              </Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Maybe Later"
            onPress={() => {
              void triggerLightHaptic();
              onDismiss();
            }}
            style={({ pressed }) => [
              styles.dismissBtn,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text
              style={[
                styles.dismissText,
                { color: theme.colors.ink.secondary },
              ]}
            >
              Maybe Later
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
});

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
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    gap: 10,
    alignItems: "center",
  },
  iconBadge: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  title: {
    fontSize: 19,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19.5,
    textAlign: "center",
    marginBottom: 6,
  },
  supportRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    width: "100%",
  },
  supportButton: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  supportLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  dismissBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginTop: 2,
  },
  dismissText: {
    fontSize: 13.5,
    fontWeight: "600",
  },
});
