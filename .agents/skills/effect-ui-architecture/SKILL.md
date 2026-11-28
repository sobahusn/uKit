---
name: effect-ui-architecture
description: Enforce idiomatic Elm Architecture patterns using effect, @effect/ui, @effect/ui-native, @effect/ui-kit, and @effect/vitest for uKit Mobile. Trigger whenever creating or editing state machines, commands, layers, or story tests.
---

# Effect UI & Elm Architecture Rules

1. **Strict Separation of Concerns:**
   - `*.schema.ts`: Define `Model` with `Schema.Struct` and `Messages` with `UiSchema.TaggedEnum`.
   - `*.commands.ts`: Define async side-effects with `Command.make(...)` yielding `Effect` services. Never perform raw `fetch` or native Expo calls directly in `update` or `view`.
   - `*.update.ts`: Pure state transitions using `$.evolve({ ... })` and `$.run(SomeCommand.make(...))`.
   - `*.view.tsx`: Pure presentation wrapping `@effect/ui-kit` headless primitives with React Native components (`View`, `Text`, `Pressable`) and NativeWind classes.

2. **Typed Error Handling:**
   - Define domain errors with `Data.TaggedError("ErrorName")<{ readonly cause?: unknown; readonly message: string }>`.
   - Catch errors inside `Command` pipelines via `Effect.catchAll` and map them into an explicit failure `Message` (e.g., `FailedConversion({ reason })`) so the UI transitions cleanly to an error state.

3. **Deterministic Testing:**
   - Test every state transition in `tests/*.story.test.ts` using `Story.make(Component, props)` from `@effect/ui/testing` and `it.effect` from `@effect/vitest`.
   - Resolve commands manually via `.expectExact(Command).resolve(Command, SuccessMessage)` without mocking global timers or native modules.
