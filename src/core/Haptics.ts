import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { getHapticsEnabled } from "./SettingsLayer";

function canTriggerHaptics(): boolean {
  return Platform.OS !== "web" && getHapticsEnabled();
}

export async function triggerLightHaptic(): Promise<void> {
  if (!canTriggerHaptics()) return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Ignore on emulators or devices without haptic hardware
  }
}

export async function triggerSelectionHaptic(): Promise<void> {
  if (!canTriggerHaptics()) return;
  try {
    await Haptics.selectionAsync();
  } catch {
    // Ignore on emulators or devices without haptic hardware
  }
}

export async function triggerSuccessHaptic(): Promise<void> {
  if (!canTriggerHaptics()) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore on emulators or devices without haptic hardware
  }
}

export async function triggerErrorHaptic(): Promise<void> {
  if (!canTriggerHaptics()) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  } catch {
    // Ignore on emulators or devices without haptic hardware
  }
}

export async function triggerMediumHaptic(): Promise<void> {
  if (!canTriggerHaptics()) return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch {
    // Ignore on emulators or devices without haptic hardware
  }
}

export async function triggerWarningHaptic(): Promise<void> {
  if (!canTriggerHaptics()) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // Ignore on emulators or devices without haptic hardware
  }
}
