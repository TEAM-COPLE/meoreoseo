This is an Expo/React Native mobile application (`meoreoseo`). Prioritize mobile-first patterns, performance, and cross-platform compatibility.

> **Shared Agent Instructions**: This file (`AGENTS.md`) is the single source of truth for all AI coding agents working in this repository, including **Gemini** (`GEMINI.md`) and **Claude** (`CLAUDE.md`).

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Versioning Policy & Automatic Sync (REQUIRED)

App versions follow a strict 3-part format `MAJOR.MINOR.PATCH` (e.g. `1.0.0`), with `version.json` as the single source of truth.

| Segment | When to Increment | Example |
| :--- | :--- | :--- |
| **MAJOR** (first digit) | Core architecture, framework, or structural overhaul (뼈대 변경) | `1.2.0` → `2.0.0` |
| **MINOR** (second digit) | A new user-facing feature is added (resets `PATCH` to `0`) | `1.2.0` → `1.3.0` |
| **PATCH** (third digit) | Bug fixes, minor fixes to existing features, or library/dependency patches **without** adding new features | `1.2.0` → `1.2.1` |
| **No bump** | Documentation, release notes, or agent instruction updates only (no app code or library changes) | Keep current version |

### Mandatory Workflow on Every Development Task

Whenever you make app code or dependency changes, automatically manage the version before finishing:

1. Determine the bump level (`MAJOR` / `MINOR` / `PATCH`) from the table above based on the changes made in the task.
2. Update `version.json` and synchronize all versioned files (`app.json`, `package.json`, `package-lock.json`, `README.md`) in one step:
   ```bash
   npm run version:sync -- <new-version>
   ```
   (Or edit `version.json` first and run `npm run version:sync`.)
3. Verify synchronization before completing the task:
   ```bash
   npm run version:check
   ```
4. **Do not double-bump within the same branch/PR**: If the current branch/PR already bumped the version for this unit of work, do not increment it again on follow-up commits — only upgrade the bump level if scope grows (e.g., a `PATCH` PR later adds a new feature → change to `MINOR` relative to `main`).
5. **Expo OTA (`eas update`) caveat**: Changing `version` changes Expo's `fingerprint`-based `runtimeVersion`, so existing installed APKs will not receive OTA updates for the new version (a new APK build/release is required). If the user explicitly requests an OTA-only hotfix for an existing APK, ask before bumping `version`.

## GitHub Release Notes Policy

Whenever drafting or updating a GitHub Release note:

1. Follow the structure and design in [`docs/releases/TEMPLATE.md`](./docs/releases/TEMPLATE.md).
2. **Never use icons or emojis** (no Unicode pictographs or emoji characters in headings, tables, lists, or body text). Use clean modern typography, tables, horizontal rules, and collapsible `<details>` blocks instead.
3. Omit empty sections rather than leaving placeholders.
4. Save the completed release note at `docs/releases/v<version>.md`.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>             # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start                         # start the dev server
npx expo lint                          # lint
npx tsc --noEmit                       # typecheck
npm run version:sync                   # sync version.json -> app.json, package.json, package-lock.json, README.md
npm run version:sync -- <new-version>  # bump version.json and sync all files
npm run version:check                  # verify all version files match version.json
npx expo-doctor                        # diagnose dependency and config issues
npx expo install --fix                 # fix incompatible package versions
```

Run `npx expo lint`, `npx tsc --noEmit`, and `npm run version:check` before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- Always start work from an up-to-date `main` branch and avoid editing `owner` or `extra.eas.projectId` in `app.json` (team Expo project identifiers). See `README.dev.md` for team workflow details.
- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
