# Publishing RecordFlow to WinGet

The [manifest set](../packaging/winget/) targets the published 1.4.0 x64 NSIS
installer. RecordFlow uses [Tauri's default current-user NSIS mode](https://v2.tauri.app/reference/config/#nsisconfig).
The updater install mode controls prompts, not installation scope.

## First submission

1. Merge the license first. Confirm that the MIT grant covers 1.4.0, the
   license URL resolves, and the publisher and package name match Installed
   apps. Search for an existing entry with `winget search RecordFlow`.
2. Download the exact versioned EXE in the installer manifest. Compare
   `Get-FileHash .\RecordFlow_1.4.0_x64-setup.exe -Algorithm SHA256` with
   InstallerSha256. Stop and investigate any mismatch.
3. Run `winget validate --manifest packaging/winget` from the project root.
   In a disposable Windows VM with local manifests enabled, run
   `winget install --manifest packaging/winget --silent`. Check launch,
   per-user scope and uninstall. Follow [Microsoft's submission guide](https://learn.microsoft.com/windows/package-manager/package/repository).
4. Fork [microsoft/winget-pkgs](https://github.com/microsoft/winget-pkgs).
   On a new branch from its current default branch, copy only the three YAML
   files into `manifests/w/WaqarAhmed/RecordFlow/1.4.0/`. Check that the
   schema version still meets the repository's minimum. Validate that folder,
   commit and open a pull request titled `New package: WaqarAhmed.RecordFlow version 1.4.0`.
5. Complete any contributor agreement, address validation or review comments,
   then check `winget show --id WaqarAhmed.RecordFlow --exact` after indexing.

## Later versions

Once the first submission is accepted, use [WinGetCreate](https://github.com/microsoft/winget-create)
to update the existing identifier. A separate job triggered by a published
release can fetch the final versioned EXE, verify its digest, run
`wingetcreate update WaqarAhmed.RecordFlow --version <version> --urls <exe-url>`,
validate the output and submit a pull request with a dedicated credential.
Review the generated files before enabling automatic submission. Never reuse
an older checksum or a moving latest URL.
