import { ImagePlus, X } from "lucide-react-native";
import React, { useSyncExternalStore } from "react";
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import Svg, { Circle, Path, Polygon, Rect } from "react-native-svg";
import { triggerLightHaptic } from "../../core/Haptics";
import {
  type GuestAvatarSpec,
  PRESET_AVATARS,
  type PresetAvatarId,
  closeAvatarPicker,
  getGuestProfileState,
  pickAndPersistCustomAvatar,
  setGuestDisplayName,
  setGuestPresetAvatar,
  subscribeGuestProfile,
} from "../../core/storage/guestProfile";
import { type AppTheme, THEMES } from "../../theme/themes";

function PresetVectorEmblem({
  presetId,
  size,
  theme,
}: {
  readonly presetId: PresetAvatarId;
  readonly size: number;
  readonly theme: AppTheme;
}) {
  const accent = theme.colors.accent.primary;
  const bg = theme.colors.bg.tonal;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect x={2} y={2} width={96} height={96} rx={30} fill={bg} />
      {presetId === "ukit-monogram" ? (
        <Path
          d="M 32 29 V 53 C 32 65 40 73 50 73 C 60 73 68 65 68 53 V 29"
          fill="none"
          stroke={accent}
          strokeWidth={12}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : presetId === "cyber-shield" ? (
        <>
          <Path
            d="M 50 18 L 76 29 V 50 C 76 66 64 78 50 83 C 36 78 24 66 24 50 V 29 Z"
            fill="none"
            stroke={accent}
            strokeWidth={7.5}
            strokeLinejoin="round"
          />
          <Circle cx={50} cy={49} r={10} fill={accent} />
        </>
      ) : presetId === "origami-prism" ? (
        <>
          <Polygon
            points="50,18 82,74 18,74"
            fill="none"
            stroke={accent}
            strokeWidth={7.5}
            strokeLinejoin="round"
          />
          <Path
            d="M 50 18 V 74 M 34 46 L 66 46"
            fill="none"
            stroke={accent}
            strokeWidth={5.5}
            strokeLinecap="round"
          />
        </>
      ) : presetId === "terminal-pulse" ? (
        <Path
          d="M 22 52 H 35 L 43 32 L 55 68 L 64 46 L 71 52 H 78"
          fill="none"
          stroke={accent}
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <Circle
            cx={50}
            cy={50}
            r={26}
            fill="none"
            stroke={accent}
            strokeWidth={6}
            strokeOpacity={0.45}
          />
          <Circle
            cx={50}
            cy={50}
            r={13}
            fill="none"
            stroke={accent}
            strokeWidth={7}
          />
          <Circle cx={71} cy={32} r={6} fill={accent} />
        </>
      )}
    </Svg>
  );
}

export const GuestAvatar = React.memo(function GuestAvatar({
  avatar,
  size = 36,
  theme = THEMES.charcoal,
}: {
  readonly avatar: GuestAvatarSpec;
  readonly size?: number | undefined;
  readonly theme?: AppTheme | undefined;
}) {
  if (avatar.kind === "custom") {
    return (
      <Image
        source={{ uri: avatar.uri }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
        }}
      />
    );
  }
  return (
    <PresetVectorEmblem
      presetId={avatar.presetId}
      size={size}
      theme={theme}
    />
  );
});

export function GuestAvatarHost({
  size = 36,
  theme = THEMES.charcoal,
}: {
  readonly size?: number | undefined;
  readonly theme?: AppTheme | undefined;
}) {
  const profile = useSyncExternalStore(
    subscribeGuestProfile,
    getGuestProfileState,
    getGuestProfileState,
  );
  return <GuestAvatar avatar={profile.avatar} size={size} theme={theme} />;
}

/**
 * M3 modal sheet for customizing the offline Guest display name and choosing
 * between 5 built-in SVG avatars or importing a custom gallery photo.
 */
export const AvatarPickerModal = React.memo(function AvatarPickerModal({
  theme,
}: {
  readonly theme: AppTheme;
}) {
  const profile = useSyncExternalStore(
    subscribeGuestProfile,
    getGuestProfileState,
    getGuestProfileState,
  );
  const { width: windowWidth } = useWindowDimensions();
  const maxWidth = Math.min(400, Math.max(296, windowWidth - 40));

  if (!profile.pickerVisible) {
    return null;
  }

  return (
    <Modal
      visible={profile.pickerVisible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={closeAvatarPicker}
    >
      <Pressable
        style={styles.backdrop}
        accessibilityRole="button"
        accessibilityLabel="Close profile picker"
        onPress={() => {
          void triggerLightHaptic();
          closeAvatarPicker();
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
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.colors.ink.primary }]}>
              Guest Profile
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={() => {
                void triggerLightHaptic();
                closeAvatarPicker();
              }}
              style={[
                styles.closeBtn,
                { backgroundColor: theme.colors.bg.surface },
              ]}
            >
              <X size={16} color={theme.colors.ink.secondary} />
            </Pressable>
          </View>

          <View style={styles.previewStage}>
            <GuestAvatar avatar={profile.avatar} size={74} theme={theme} />
          </View>

          <View style={styles.inputGroup}>
            <Text
              style={[styles.inputLabel, { color: theme.colors.ink.secondary }]}
            >
              Display Name
            </Text>
            <TextInput
              value={profile.displayName}
              onChangeText={(text) => setGuestDisplayName(text)}
              placeholder="Guest"
              placeholderTextColor={theme.colors.ink.muted}
              maxLength={32}
              style={[
                styles.input,
                {
                  color: theme.colors.ink.primary,
                  backgroundColor: theme.colors.bg.surface,
                  borderColor: theme.colors.border.subtle,
                },
              ]}
            />
          </View>

          <View style={styles.presetsSection}>
            <Text
              style={[styles.inputLabel, { color: theme.colors.ink.secondary }]}
            >
              Built-In Avatars
            </Text>
            <View style={styles.presetsRow}>
              {PRESET_AVATARS.map((preset) => {
                const selected =
                  profile.avatar.kind === "preset" &&
                  profile.avatar.presetId === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    accessibilityRole="button"
                    accessibilityLabel={preset.label}
                    onPress={() => {
                      void triggerLightHaptic();
                      setGuestPresetAvatar(preset.id);
                    }}
                    style={[
                      styles.presetItem,
                      {
                        borderColor: selected
                          ? theme.colors.accent.primary
                          : theme.colors.border.subtle,
                        borderWidth: selected ? 2 : 1,
                        backgroundColor: theme.colors.bg.surface,
                      },
                    ]}
                  >
                    <PresetVectorEmblem
                      presetId={preset.id}
                      size={40}
                      theme={theme}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Import Custom Picture"
            onPress={() => {
              void triggerLightHaptic();
              void pickAndPersistCustomAvatar();
            }}
            style={({ pressed }) => [
              styles.importButton,
              {
                backgroundColor: theme.colors.bg.tonal,
                borderColor: theme.colors.border.subtle,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <ImagePlus
              size={17}
              color={theme.colors.accent.primary}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.importText,
                { color: theme.colors.ink.primary },
              ]}
            >
              Import Custom Picture
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done"
            onPress={() => {
              void triggerLightHaptic();
              closeAvatarPicker();
            }}
            style={({ pressed }) => [
              styles.doneButton,
              {
                backgroundColor: theme.colors.accent.primary,
                opacity: pressed ? 0.86 : 1,
              },
            ]}
          >
            <Text
              style={[styles.doneText, { color: theme.colors.accent.ink }]}
            >
              Done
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
    backgroundColor: "rgba(0, 0, 0, 0.56)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  card: {
    width: "100%",
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  previewStage: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: "600",
  },
  presetsSection: {
    gap: 8,
  },
  presetsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  presetItem: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  importButton: {
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  importText: {
    fontSize: 14,
    fontWeight: "600",
  },
  doneButton: {
    height: 46,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: {
    fontSize: 15,
    fontWeight: "700",
  },
});
