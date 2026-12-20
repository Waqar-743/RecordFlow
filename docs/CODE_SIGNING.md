# Windows code signing

RecordFlow signs update payloads for its in-app updater. Windows Authenticode
is a separate publisher signature. The release workflow does not currently
request a SignPath signature.

## Owner checklist

1. Review the [SignPath Foundation conditions](https://signpath.org/terms).
   Keep the repository public and actively maintained. Publish the OSI-approved
   MIT license, document the app and link an existing release. Audit bundled
   code, fonts, dependencies and the local capture fork for compatible open
   licenses. Resolve proprietary components or commercial dual licensing
   before applying. Ask the Foundation about any uncertain upstream files.
2. Require MFA for every team member on GitHub and SignPath. List the actual
   committers, reviewers and trusted release approvers. Review incoming
   changes from outside the team, especially build scripts and CI.
3. Confirm that [the release workflow](../.github/workflows/release.yml)
   builds from public tagged source. Keep a successful run URL, commit,
   downloadable EXE and MSI, project description and maintainer contact ready.
4. Review the draft below and publish a **Code signing policy** link on the
   home, download and release pages. State the actual application status.
   Include an accurate privacy policy covering automatic update checks and
   third parties. Review the Foundation's disclosure and opt-out requirements.
5. As repository owner, complete the [Foundation application](https://signpath.org/apply)
   with these links and team details. Request the free OSS subscription and
   Foundation certificate. Approval is at the Foundation's discretion.
6. After acceptance, enroll the repository and verified build origin with
   SignPath, configure roles, manual release approval, and artifact rules for
   RecordFlow binaries only. Enforce the product name and one product version
   across the build. Exclude third-party binaries from signing.
7. Test in a separate workflow before changing releases. Sign the application
   before packaging, then sign the installers. Check each signature with
   `Get-AuthenticodeSignature` and verify a clean-machine install. Generate
   updater signatures and WinGet hashes from the final signed bytes. Test
   an update from the previous release before publishing.

## Code signing policy (draft for owner review)

RecordFlow is maintained by [Waqar Ahmed](https://github.com/Waqar-743),
the proposed committer, reviewer and signing approver. Only automated builds
from reviewed source in the [public repository](https://github.com/Waqar-743/RecordFlow)
are eligible for signing. Each release requires manual approval.

Recordings, audio and editing projects stay on the device. Automatic update
checks contact GitHub for release metadata and can be disabled in About.
Choosing to download an update contacts GitHub for the installer. See the
[GitHub privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement).

**Attribution to publish once approved**

Free code signing provided by [SignPath.io](https://about.signpath.io/),
certificate by [SignPath Foundation](https://signpath.org/).
