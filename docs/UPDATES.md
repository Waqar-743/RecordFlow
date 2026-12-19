# In-app updates: developer notes

> Maintainer: **Waqar Ahmed** ([@Waqar-743](https://github.com/Waqar-743)) · Applies to RecordFlow **1.4.0 and later**

RecordFlow updates itself from GitHub Releases using the official
[Tauri v2 updater](https://v2.tauri.app/plugin/updater/). This guide covers how it works,
how to ship a release, and how to look after the signing key.

---

## 1. What the user sees

| Moment | What happens |
| :--- | :--- |
| ~10 s after launch, then every 6 h | A quiet background check. Nothing appears unless a newer version exists. Failed checks stay silent. |
| Update found | A small card in the bottom-right corner shows the version and the first highlights from the release notes. **Download update** or **Later** (hides that version for 24 h). An **Update x.y.z** pill stays in the top bar. |
| Downloading | Progress bar with MB and percent. The user can **Hide** it and keep working. |
| Ready | "Downloaded and verified." **Restart & install** closes RecordFlow, runs the installer in passive mode and reopens the new version. |
| While recording | The pop-up and top-bar pill wait. Install is disabled until the recording stops. |
| Project open in Edit Studio | The card offers **Save project** before restarting. |
| Manual check | Top bar **About (i)** → **Check for updates**, or tray → **Check for Updates**. Manual checks also report "You're up to date" and errors, with **Try again** and **Download manually**. |

Users can turn off automatic checks in **About → Check automatically**. Preferences are stored in
`localStorage` under `recordflow.updates.v1`.

## 2. How it works

```
GitHub Release vX.Y.Z
 ├─ RecordFlow_X.Y.Z_x64-setup.exe      + .sig  (NSIS, preferred)
 ├─ RecordFlow_X.Y.Z_x64_en-US.msi      + .sig
 └─ latest.json  ← { version, notes, pub_date, platforms: { windows-x86_64[-nsis|-msi]: { url, signature } } }
          ▲
          │ GET https://github.com/Waqar-743/RecordFlow/releases/latest/download/latest.json
          │
RecordFlow (installed)
 ├─ src/hooks/useAppUpdates.ts     state machine: check → download → ready → install, scheduling, snooze, tray event
 ├─ src/components/UpdatePrompt.tsx    bottom-right pop-up (one view per step)
 ├─ src/components/AboutModal.tsx      version, developer, links, check now, auto-check toggle
 ├─ src/utils/updates.ts            APP_INFO, release-note summary, friendly error messages, prefs
 └─ Rust: tauri-plugin-updater      downloads and verifies the minisign signature, then launches the installer
```

| File | Role |
| :--- | :--- |
| `src-tauri/tauri.conf.json` → `plugins.updater` | Endpoint, **public key**, `installMode: "passive"` |
| `src-tauri/tauri.conf.json` → `bundle.createUpdaterArtifacts` | Makes `tauri build` emit `.sig` files (requires the private key) |
| `src-tauri/capabilities/updates.json` | Grants `updater:default` to the **main** window only |
| `src-tauri/src/lib.rs` | Registers `tauri_plugin_updater` |
| `src-tauri/src/tray.rs` | Tray "Check for Updates" emits `recordflow-check-updates` to the main window |
| `.github/workflows/release.yml` | Version check, signed build, release notes, `latest.json` |
| `docs/releases/<version>.md` | Release notes. The first bullet points become the pop-up's "What's new". |

### Security model

- **Signature verification.** Every installer is signed with a private key that only the release
  workflow has. The app checks the signature against the public key compiled into it before
  installing. A tampered or unsigned file is rejected, even if GitHub or the network is compromised.
- **HTTPS only.** Release builds refuse non-HTTPS update endpoints.
- **Least privilege.** Only the main Studio window can check, download or install. The floating
  controls, teleprompter and region-picker windows cannot.
- **No silent installs.** Nothing installs without an explicit click, and never during a recording.

## 3. Shipping a release

1. Bump the version in all three places (the workflow fails if they differ):
   - `package.json` → `"version"`
   - `src-tauri/tauri.conf.json` → `"version"`
   - `src-tauri/Cargo.toml` → `version`
   - also `FALLBACK_APP_VERSION` in `src/utils/updates.ts` (used only in the browser preview)
2. Write `docs/releases/<version>.md`. Lead with 3–5 short `- **Title.** sentence` bullets.
   The pop-up shows the first four.
3. Commit, then tag and push:
   ```bash
   git tag v1.4.1
   git push origin v1.4.1
   ```
4. The **Build and Release** workflow builds, signs, publishes the release and uploads `latest.json`.
   Within six hours, or at next launch, every installed copy on 1.4.0+ is offered the update.

> **Release must not be a draft or pre-release.** The endpoint uses `/releases/latest/`,
> which only resolves to the newest *published, non-pre-release* release.

## 4. The signing key (one-time setup)

The updater needs a key pair. The **public** key is already in `tauri.conf.json`. The matching
**private** key was generated on the maintainer's machine:

```
%USERPROFILE%\.tauri\recordflow-updater.key            ← private key (secret)
%USERPROFILE%\.tauri\recordflow-updater.key.password   ← its password (secret)
%USERPROFILE%\.tauri\recordflow-updater.key.pub        ← public key (already in tauri.conf.json)
```

Add the two secrets to GitHub under **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
| :--- | :--- |
| `TAURI_SIGNING_PRIVATE_KEY` | full contents of `recordflow-updater.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | contents of `recordflow-updater.key.password` |

**Back up the private key and password somewhere safe, such as a password manager.** If they are
lost, installed copies can never verify a new update again, and every user would have to reinstall
by hand. Never commit them.

To rotate the key, generate a new pair with `npx tauri signer generate -w <path>`, put the new
public key in `tauri.conf.json`, update both secrets, and ship one release. Copies that installed
that release accept the new key from then on.

## 5. Testing an update end to end

1. Build and install an **older** version locally (for example 1.4.0) with the real public key:
   `npm run tauri build`, with the two `TAURI_SIGNING_*` variables set in your shell.
2. Publish a newer signed release (for example 1.4.1) with the workflow.
3. Launch the installed 1.4.0, open **About → Check for updates**, then download, install and
   confirm it reopens as 1.4.1.
4. Also try: offline (manual check shows "Couldn't reach GitHub"), during a recording (install
   disabled), with a project open (Save project prompt), and **Later** (no pop-up for 24 h).

## 6. Troubleshooting

| Symptom | Likely cause |
| :--- | :--- |
| Workflow fails at "Resolve version" | The tag doesn't match all three version fields, or `docs/releases/<version>.md` is missing |
| Workflow fails at "Check the updater signing key" | Secrets not set |
| App says "No update information is published" | Release is a draft or pre-release, or `latest.json` wasn't uploaded |
| App says "couldn't be verified" | The release was signed with a different private key than the public key in the app |
| Nothing happens in `npm run dev` | Expected: the browser preview has no updater. Use an installed build. |

## 7. Users on 1.3.7 or earlier

Those versions shipped without the updater, so they cannot update themselves. They need to install
1.4.0 manually **once**. Settings (`%APPDATA%\RecordFlow`) and recordings (`Videos\RecordFlow`)
are kept. Every later version then arrives in-app.
