import { Effect, Queue, Stream } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";

export type PresetAvatarId =
  | "ukit-monogram"
  | "cyber-shield"
  | "origami-prism"
  | "terminal-pulse"
  | "aurora-orbit";

export const PRESET_AVATARS: readonly {
  readonly id: PresetAvatarId;
  readonly label: string;
}[] = [
  { id: "ukit-monogram", label: "uKit Monogram" },
  { id: "cyber-shield", label: "Cyber Shield" },
  { id: "origami-prism", label: "Origami Prism" },
  { id: "terminal-pulse", label: "Terminal Pulse" },
  { id: "aurora-orbit", label: "Aurora Orbit" },
];

export type GuestAvatarSpec =
  | { readonly kind: "preset"; readonly presetId: PresetAvatarId }
  | { readonly kind: "custom"; readonly uri: string };

export interface GuestProfileState {
  readonly displayName: string;
  readonly avatar: GuestAvatarSpec;
  readonly pickerVisible: boolean;
}

const PROFILE_FILE_NAME = "ukit-guest-profile.json";
const AVATAR_DIR_NAME = "ukit_avatar";
const DEFAULT_DISPLAY_NAME = "Guest";
const DEFAULT_AVATAR: GuestAvatarSpec = {
  kind: "preset",
  presetId: "ukit-monogram",
};

export const guestDisplayNameAtom = Atom.make<string>(DEFAULT_DISPLAY_NAME);
export const guestAvatarAtom = Atom.make<GuestAvatarSpec>(DEFAULT_AVATAR);
const guestProfileRegistry = AtomRegistry.make();

let currentProfile: GuestProfileState = {
  displayName: DEFAULT_DISPLAY_NAME,
  avatar: DEFAULT_AVATAR,
  pickerVisible: false,
};

let hydrated = false;
const listeners = new Set<() => void>();
const streamListeners = new Set<(state: GuestProfileState) => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
  for (const listener of streamListeners) {
    listener(currentProfile);
  }
}

function isValidPresetId(value: unknown): value is PresetAvatarId {
  return (
    typeof value === "string" &&
    PRESET_AVATARS.some((item) => item.id === value)
  );
}

function getProfileFile(): File {
  return new File(Paths.document, PROFILE_FILE_NAME);
}

function getAvatarDirectory(): Directory {
  return new Directory(Paths.document, AVATAR_DIR_NAME);
}

export function normalizeGuestDisplayName(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 32) : DEFAULT_DISPLAY_NAME;
}

function writeProfileSync(state: GuestProfileState): void {
  try {
    getProfileFile().write(
      JSON.stringify({
        displayName: state.displayName,
        avatar: state.avatar,
      }),
    );
  } catch {
    // Ignore disk write errors in test/restricted environments
  }
}

export function hydrateGuestProfile(): GuestProfileState {
  if (hydrated) {
    return currentProfile;
  }
  hydrated = true;
  try {
    const file = getProfileFile();
    if (!file.exists) {
      return currentProfile;
    }
    const parsed = JSON.parse(file.textSync()) as {
      readonly displayName?: unknown;
      readonly avatar?: {
        readonly kind?: unknown;
        readonly presetId?: unknown;
        readonly uri?: unknown;
      };
    };
    const displayName =
      typeof parsed.displayName === "string"
        ? normalizeGuestDisplayName(parsed.displayName)
        : DEFAULT_DISPLAY_NAME;

    let avatar: GuestAvatarSpec = DEFAULT_AVATAR;
    if (
      parsed.avatar?.kind === "preset" &&
      isValidPresetId(parsed.avatar.presetId)
    ) {
      avatar = { kind: "preset", presetId: parsed.avatar.presetId };
    } else if (
      parsed.avatar?.kind === "custom" &&
      typeof parsed.avatar.uri === "string" &&
      parsed.avatar.uri.trim().length > 0
    ) {
      try {
        if (new File(parsed.avatar.uri).exists) {
          avatar = { kind: "custom", uri: parsed.avatar.uri };
        }
      } catch {
        avatar = DEFAULT_AVATAR;
      }
    }

    guestProfileRegistry.set(guestDisplayNameAtom, displayName);
    guestProfileRegistry.set(guestAvatarAtom, avatar);
    currentProfile = {
      ...currentProfile,
      displayName,
      avatar,
    };
    notify();
  } catch {
    // Keep defaults on parse failure
  }
  return currentProfile;
}

export function getGuestProfileState(): GuestProfileState {
  return currentProfile;
}

export function subscribeGuestProfile(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const guestProfileUpdatesStream: Stream.Stream<GuestProfileState> =
  Stream.callback<GuestProfileState>((queue) =>
    Effect.sync(() => {
      const emit = (state: GuestProfileState) => {
        Queue.offerUnsafe(queue, state);
      };
      streamListeners.add(emit);
      return Effect.sync(() => {
        streamListeners.delete(emit);
      });
    }),
  );

export function setGuestDisplayName(name: string): GuestProfileState {
  const normalized = normalizeGuestDisplayName(name);
  guestProfileRegistry.set(guestDisplayNameAtom, normalized);
  currentProfile = {
    ...currentProfile,
    displayName: normalized,
  };
  writeProfileSync(currentProfile);
  notify();
  return currentProfile;
}

export function setGuestPresetAvatar(presetId: PresetAvatarId): GuestProfileState {
  const nextAvatar: GuestAvatarSpec = { kind: "preset", presetId };
  guestProfileRegistry.set(guestAvatarAtom, nextAvatar);
  currentProfile = {
    ...currentProfile,
    avatar: nextAvatar,
  };
  writeProfileSync(currentProfile);
  notify();
  return currentProfile;
}

export function openAvatarPicker(): void {
  currentProfile = {
    ...currentProfile,
    pickerVisible: true,
  };
  notify();
}

export function closeAvatarPicker(): void {
  if (!currentProfile.pickerVisible) {
    return;
  }
  currentProfile = {
    ...currentProfile,
    pickerVisible: false,
  };
  notify();
}

export async function pickAndPersistCustomAvatar(): Promise<GuestProfileState | null> {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (result.canceled || result.assets.length === 0) {
      return null;
    }
    const picked = result.assets[0];
    if (!picked?.uri) {
      return null;
    }

    const avatarDir = getAvatarDirectory();
    if (!avatarDir.exists) {
      avatarDir.create({ intermediates: true, idempotent: true });
    }

    // Clear previous custom avatar files inside ukit_avatar/
    try {
      for (const entry of avatarDir.list()) {
        if (entry instanceof File && entry.exists) {
          entry.delete();
        }
      }
    } catch {
      // Ignore cleanup errors
    }

    const extMatch = /\.([a-zA-Z0-9]+)(?:\?|$)/.exec(picked.uri);
    const ext = extMatch?.[1]?.toLowerCase() ?? "jpg";
    const targetFile = new File(avatarDir, `avatar_${Date.now()}.${ext}`);
    new File(picked.uri).copy(targetFile);

    const nextAvatar: GuestAvatarSpec = {
      kind: "custom",
      uri: targetFile.uri,
    };
    guestProfileRegistry.set(guestAvatarAtom, nextAvatar);
    currentProfile = {
      ...currentProfile,
      avatar: nextAvatar,
    };
    writeProfileSync(currentProfile);
    notify();
    return currentProfile;
  } catch {
    return null;
  }
}

export function resetGuestProfileForTest(): void {
  hydrated = true;
  guestProfileRegistry.set(guestDisplayNameAtom, DEFAULT_DISPLAY_NAME);
  guestProfileRegistry.set(guestAvatarAtom, DEFAULT_AVATAR);
  currentProfile = {
    displayName: DEFAULT_DISPLAY_NAME,
    avatar: DEFAULT_AVATAR,
    pickerVisible: false,
  };
}
