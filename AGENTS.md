This is an Expo/React Native mobile application (`ukit-mobile`) built with **Bun**, **Expo SDK 58+**, **Effect (`@effect/ui`, `@effect/ui-kit`)**, and **100% offline on-device file conversion engines**. Prioritize mobile-first patterns, zero backend dependency, strict type safety, and cross-platform compatibility (Android & iOS).

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch `https://docs.expo.dev/llms.txt` — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Always use `bunx` / `bun` because `bun.lock` is present.

```bash
bunx expo install <package>   # ALWAYS use for Expo/RN native packages — resolves SDK-compatible versions
bun add --exact <package>     # Use for pure JS/Effect packages
bunx expo start               # Start the dev server
bunx expo lint                # Lint codebase
bunx tsc --noEmit             # Strict TypeScript check
bun run test                  # Run Vitest + @effect/vitest story tests (NEVER bare `bun test`)
bunx expo-doctor              # Diagnose dependency and config issues
bunx expo install --fix       # Fix incompatible package versions
```

## Git & Conventional Commits

Follow the **Conventional Commits 1.0.0** specification for every commit message. Format:

`<type>(<scope>): <imperative summary in lowercase>`

### Allowed Types

- `feat`: New feature or conversion engine capability (e.g., `feat(pdf): add multi-file merge engine via pdf-lib`)
- `fix`: Bug fix or type/runtime error resolution (e.g., `fix(fs): ensure temp cache directory exists before write`)
- `refactor`: Code restructuring without behavior change (e.g., `refactor(workspace): extract mime detection into pure utility`)
- `test`: Adding or updating Vitest / Effect Story tests (e.g., `test(workspace): add story tests for image compression flow`)
- `chore`: Tooling, dependencies, Expo config, or build setup (e.g., `chore(deps): configure expo sdk 58 and effect-ui`)
- `docs`: Documentation updates (`AGENT.md`, `PLAN.md`, `README.md`)

### Allowed Scopes

`core`, `workspace`, `history`, `ui`, `pdf`, `image`, `fs`, `picker`, `config`, `deps`

### Commit Rules

1. Keep the subject line under 72 characters, imperative mood, no trailing period.
2. Commit atomically per completed phase or logical unit—never bundle unrelated changes into one commit.
3. Always pass `bunx tsc --noEmit`, `bunx expo lint`, and `bun run test` before committing.

## Mandatory Effect UI & Native Component Rule (ZERO EXCEPTIONS)

This project explicitly installs `effect` (`^4.1.7`), `@effect/ui`, and `@effect/ui-native`. Every screen, drawer, interactive widget, form control, and stateful feature MUST be built as an **`@effect/ui` / `@effect/ui-native` Component** (`Native.component` / `UiSchema` / `Command` / pure `update`).

- **STRICTLY FORBIDDEN:**
  - Do NOT use `React.useState`, `React.useReducer`, `React.useEffect`, `React.useContext`, or third-party state libraries (Zustand, Redux, Jotai) for component state, drawers, modals, inputs, or async operations.
  - Do NOT write plain functional React components (`export function MyComponent()`) for stateful UI.
- **STRICTLY REQUIRED:**
  1. Build stateful UI components using **`@effect/ui-native`** (`Native.component`) and **`@effect/ui`**.
  2. Model all component state with `Schema.Struct` and all user/system events with `UiSchema.TaggedEnum`.
  3. Perform all state mutations purely inside `update` via `$.evolve({ ... })` or returning the next `Model`.
  4. Model all side effects (file picking, PDF manipulation, image compression, file system I/O, sharing) as `Command.make(name, options, handler)` backed by `Effect` Service `Layers` (`src/core/`).
  5. Track loading/execution states natively via `h.isRunning(MyCommand)` inside the `view`—never add manual `isLoading` booleans to `Model`.
