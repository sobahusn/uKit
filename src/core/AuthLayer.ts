import { Context, Data, Effect, Layer, Queue, Schema, Stream } from "effect";
import * as AuthSession from "expo-auth-session";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { formatCauseMessage } from "../utils/formatters";

WebBrowser.maybeCompleteAuthSession();

export const AUTH_PROVIDERS = ["google", "github"] as const;
export type AuthProvider = (typeof AUTH_PROVIDERS)[number];

export const AuthUserSchema = Schema.Struct({
  provider: Schema.Literals(["google", "github"]),
  id: Schema.String,
  displayName: Schema.String,
  email: Schema.String,
  avatarUrl: Schema.NullOr(Schema.String),
  signedInAt: Schema.Number,
});

export type AuthUser = typeof AuthUserSchema.Type;
export type AuthSessionState = AuthUser | null;

export class AuthError extends Data.TaggedError("AuthError")<{
  readonly operation: string;
  readonly provider?: AuthProvider | undefined;
  readonly message: string;
  readonly cause?: unknown;
}> {}

const SECURE_STORE_KEY = "ukit.auth.session.v1";

const GOOGLE_DISCOVERY: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenEndpoint: "https://oauth2.googleapis.com/token",
  revocationEndpoint: "https://oauth2.googleapis.com/revoke",
  userInfoEndpoint: "https://openidconnect.googleapis.com/v1/userinfo",
};

const GITHUB_DISCOVERY: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: "https://github.com/login/oauth/authorize",
  tokenEndpoint:
    process.env.EXPO_PUBLIC_GITHUB_TOKEN_URL ??
    "https://github.com/login/oauth/access_token",
  userInfoEndpoint: "https://api.github.com/user",
};

let activeSession: AuthSessionState = null;
const authListeners = new Set<(session: AuthSessionState) => void>();

export function getCurrentAuthSession(): AuthSessionState {
  return activeSession;
}

export function subscribeAuthSession(
  listener: (session: AuthSessionState) => void,
): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

export function publishAuthSession(next: AuthSessionState): void {
  activeSession = next;
  for (const listener of authListeners) {
    listener(next);
  }
}

export const authChangesStream: Stream.Stream<AuthSessionState> =
  Stream.callback<AuthSessionState>((queue) =>
    Effect.sync(() => {
      const unsubscribe = subscribeAuthSession((next) => {
        Queue.offerUnsafe(queue, next);
      });
      return Effect.sync(unsubscribe);
    }),
  );

function normalizeStoredUser(raw: unknown): AuthUser | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.provider !== "google" && obj.provider !== "github") {
    return null;
  }
  if (typeof obj.id !== "string" || typeof obj.displayName !== "string") {
    return null;
  }
  return {
    provider: obj.provider,
    id: obj.id,
    displayName: obj.displayName,
    email: typeof obj.email === "string" ? obj.email : "",
    avatarUrl: typeof obj.avatarUrl === "string" ? obj.avatarUrl : null,
    signedInAt:
      typeof obj.signedInAt === "number" ? obj.signedInAt : Date.now(),
  };
}

async function readSecureSession(): Promise<AuthSessionState> {
  const available = await SecureStore.isAvailableAsync().catch(() => false);
  if (!available) {
    return activeSession;
  }
  const raw = await SecureStore.getItemAsync(SECURE_STORE_KEY);
  if (!raw) {
    return null;
  }
  try {
    return normalizeStoredUser(JSON.parse(raw));
  } catch {
    return null;
  }
}

async function writeSecureSession(session: AuthSessionState): Promise<void> {
  const available = await SecureStore.isAvailableAsync().catch(() => false);
  if (!available) {
    return;
  }
  if (session === null) {
    await SecureStore.deleteItemAsync(SECURE_STORE_KEY);
    return;
  }
  await SecureStore.setItemAsync(SECURE_STORE_KEY, JSON.stringify(session));
}

async function authenticateWithGoogle(): Promise<AuthUser> {
  const clientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    throw new AuthError({
      operation: "signInWithGoogle",
      provider: "google",
      message:
        "Google OAuth Client ID is not configured (set EXPO_PUBLIC_GOOGLE_CLIENT_ID). All conversion tools continue working offline.",
    });
  }

  const redirectUri = AuthSession.makeRedirectUri({
    scheme: "ukit",
    path: "auth/google",
  });

  const request = new AuthSession.AuthRequest({
    clientId,
    scopes: ["openid", "profile", "email"],
    redirectUri,
    usePKCE: true,
    responseType: AuthSession.ResponseType.Code,
  });

  const result = await request.promptAsync(GOOGLE_DISCOVERY);
  if (result.type === "cancel" || result.type === "dismiss") {
    throw new AuthError({
      operation: "signInWithGoogle",
      provider: "google",
      message: "Google sign-in was cancelled.",
    });
  }
  if (result.type !== "success" || !result.params.code) {
    throw new AuthError({
      operation: "signInWithGoogle",
      provider: "google",
      message:
        result.type === "error"
          ? result.error?.message ?? "Google authorization failed."
          : "Google authorization did not return a code.",
    });
  }

  const token = await AuthSession.exchangeCodeAsync(
    {
      clientId,
      code: result.params.code,
      redirectUri,
      ...(request.codeVerifier
        ? { extraParams: { code_verifier: request.codeVerifier } }
        : {}),
    },
    GOOGLE_DISCOVERY,
  );

  const profile = await AuthSession.fetchUserInfoAsync(
    { accessToken: token.accessToken },
    GOOGLE_DISCOVERY,
  );

  return {
    provider: "google",
    id: String(profile.sub ?? profile.id ?? Date.now()),
    displayName: String(profile.name ?? profile.email ?? "Google User"),
    email: String(profile.email ?? ""),
    avatarUrl: typeof profile.picture === "string" ? profile.picture : null,
    signedInAt: Date.now(),
  };
}

async function authenticateWithGithub(): Promise<AuthUser> {
  const clientId = process.env.EXPO_PUBLIC_GITHUB_CLIENT_ID?.trim();
  if (!clientId) {
    throw new AuthError({
      operation: "signInWithGithub",
      provider: "github",
      message:
        "GitHub OAuth Client ID is not configured (set EXPO_PUBLIC_GITHUB_CLIENT_ID). All conversion tools continue working offline.",
    });
  }

  const redirectUri = AuthSession.makeRedirectUri({
    scheme: "ukit",
    path: "auth/github",
  });

  const request = new AuthSession.AuthRequest({
    clientId,
    scopes: ["read:user", "user:email"],
    redirectUri,
    usePKCE: true,
    responseType: AuthSession.ResponseType.Code,
  });

  const result = await request.promptAsync(GITHUB_DISCOVERY);
  if (result.type === "cancel" || result.type === "dismiss") {
    throw new AuthError({
      operation: "signInWithGithub",
      provider: "github",
      message: "GitHub sign-in was cancelled.",
    });
  }
  if (result.type !== "success" || !result.params.code) {
    throw new AuthError({
      operation: "signInWithGithub",
      provider: "github",
      message:
        result.type === "error"
          ? result.error?.message ?? "GitHub authorization failed."
          : "GitHub authorization did not return a code.",
    });
  }

  const token = await AuthSession.exchangeCodeAsync(
    {
      clientId,
      clientSecret: process.env.EXPO_PUBLIC_GITHUB_CLIENT_SECRET,
      code: result.params.code,
      redirectUri,
      ...(request.codeVerifier
        ? { extraParams: { code_verifier: request.codeVerifier } }
        : {}),
    },
    GITHUB_DISCOVERY,
  );

  const userRes = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token.accessToken}`,
    },
  });
  if (!userRes.ok) {
    throw new AuthError({
      operation: "signInWithGithub",
      provider: "github",
      message: `Failed to fetch GitHub profile (${userRes.status}).`,
    });
  }
  const userJson = (await userRes.json()) as Record<string, unknown>;
  let email = typeof userJson.email === "string" ? userJson.email : "";

  if (!email) {
    const emailsRes = await fetch("https://api.github.com/user/emails", {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token.accessToken}`,
      },
    }).catch(() => null);
    if (emailsRes && emailsRes.ok) {
      const emailsJson = (await emailsRes.json()) as readonly {
        readonly email?: string;
        readonly primary?: boolean;
      }[];
      const primary =
        emailsJson.find((entry) => entry.primary && entry.email) ?? emailsJson[0];
      if (primary?.email) {
        email = primary.email;
      }
    }
  }

  return {
    provider: "github",
    id: String(userJson.id ?? Date.now()),
    displayName: String(userJson.name ?? userJson.login ?? "GitHub User"),
    email,
    avatarUrl:
      typeof userJson.avatar_url === "string" ? userJson.avatar_url : null,
    signedInAt: Date.now(),
  };
}

export interface AuthServiceShape {
  readonly getSession: Effect.Effect<AuthSessionState, AuthError>;
  readonly signInWithGoogle: Effect.Effect<AuthUser, AuthError>;
  readonly signInWithGithub: Effect.Effect<AuthUser, AuthError>;
  readonly signOut: Effect.Effect<void, AuthError>;
}

export class AuthService extends Context.Service<
  AuthService,
  AuthServiceShape
>()("@ukit/core/AuthService") {}

export const AuthLive: Layer.Layer<AuthService> = Layer.succeed(AuthService, {
  getSession: Effect.tryPromise({
    try: async () => {
      const stored = await readSecureSession();
      publishAuthSession(stored);
      return stored;
    },
    catch: (cause) =>
      new AuthError({
        operation: "getSession",
        message: "Failed to load saved authentication session.",
        cause,
      }),
  }),

  signInWithGoogle: Effect.tryPromise({
    try: async () => {
      const user = await authenticateWithGoogle();
      await writeSecureSession(user);
      publishAuthSession(user);
      return user;
    },
    catch: (cause) =>
      cause instanceof AuthError
        ? cause
        : new AuthError({
            operation: "signInWithGoogle",
            provider: "google",
            message: formatCauseMessage(
              cause,
              "Google sign-in failed unexpectedly.",
            ),
            cause,
          }),
  }),

  signInWithGithub: Effect.tryPromise({
    try: async () => {
      const user = await authenticateWithGithub();
      await writeSecureSession(user);
      publishAuthSession(user);
      return user;
    },
    catch: (cause) =>
      cause instanceof AuthError
        ? cause
        : new AuthError({
            operation: "signInWithGithub",
            provider: "github",
            message: formatCauseMessage(
              cause,
              "GitHub sign-in failed unexpectedly.",
            ),
            cause,
          }),
  }),

  signOut: Effect.tryPromise({
    try: async () => {
      await writeSecureSession(null);
      publishAuthSession(null);
    },
    catch: (cause) =>
      new AuthError({
        operation: "signOut",
        message: "Failed to clear saved authentication session.",
        cause,
      }),
  }),
});
