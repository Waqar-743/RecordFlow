# Contributing to RecordFlow

Use Windows 10 or 11 x64, Node.js 22.12+ with npm, stable Rust (MSVC),
Visual Studio C++ Build Tools with the Windows SDK, and WebView2.

1. Fork and clone the repository. Create a topic branch from the latest main.
2. Run `npm ci` at the repository root.
3. Use `npm run dev` for browser UI work or `npm run tauri dev` for native recording.
4. Keep each commit to one logical change. Use a subject like
   `fix(editor): preserve the trim range`. Leave build output out of Git.
5. Run the checks below. Open a pull request describing the change, how you
   tested it, and any Windows capture or export scenarios still to verify.

~~~sh
npx tsc --noEmit -p .
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml
~~~
