# ARAMGG skin runtime

The local runtime still uses the bundled CSLOL `mod-tools.exe` and
`cslol-dll.dll`. Their GPL license is kept in `LICENSE-CSLOL.txt`. Tools are
copied into the application data directory on first use. Existing runtime
files are preserved.

Orchestration and skin-library synchronization were adapted from
[Alban1911/Rose](https://github.com/Alban1911/Rose); its MIT license is kept in
`LICENSE-Rose.txt`. The reviewed revision is
`3b86d841220a055dcbd68d410d2c4f1c4e59379c` (2026-11-27, after release 1.5.10).

## Compatibility

Rose now uses LTK Manager via its LTF bridge, and has removed its legacy
CSLOL pipeline. This project has **not** migrated to that engine, its
base-skin rewriting or its new sound-bank processing. Those changes cannot
be applied by replacing a DLL or copying individual Python files.

On 2026-11-27 Rose reported that its skin changing no longer works after a
Vanguard update, with no ETA for a fix. Updating this project's assets does
not establish current game compatibility. The existing Chinese-client
runtime remains available for testing; no Windows in-game validation was
performed for this update.

## Resource updates

`skin-library-sync.ts` ports Rose's manifest-based synchronization from
`utils/download/skin_sync.py`: reads the public LeagueSkins manifest, downloads
changed files under `skins/`, `classic/` and `resources/`, pins each download
to the listed commit, and verifies its Git blob SHA-1 and size before an
atomic replacement. The normal path makes no GitHub API calls and no longer
downloads the repository ZIP. If a pinned commit is unavailable, a download
from `main` is accepted only if it matches the same expected hash.

Interrupted syncs record verified files in `.skin_sync_state.json`; the next
sync skips those that still match. Partial files never replace originals.
Only unmodified files recorded by a previously completed sync can be retired,
and only after the next sync completes. Untracked and user-edited obsolete
mods are preserved. Individual skin preparation uses the same pinned,
hash-verified downloader. No complete library is downloaded during skin
preparation.

The state, archives, classic resources and generated overlays remain in the
application data directory. Original custom archives are not rewritten in
the background. See the workspace `docs/rose-sync-2026-11-30.md` for the scope
and verification of this update.
