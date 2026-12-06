# Steam release setup

The desktop bundles include the Steamworks binding for Windows x64 and both Mac architectures. Set the GitHub Actions repository variable `WAYSHRINE_STEAM_APP_ID` to Wayshrine’s App ID for release builds, or set the same environment variable before running the local desktop packager. The build rejects a mismatched App ID at launch. The app can also discover the App ID supplied by the Steam launcher. Launch from the Steam library to test Steam-managed sync.

The [Steamworks draft pack](../steam/README.md) contains the upload files, store copy and media, and achievement import files and icons.

## While account verification is pending

- **Stage both desktop builds.** Run the [Desktop release workflow](../.github/workflows/desktop-release.yml) and unpack its Windows x64 and universal macOS ZIPs into separate folders. Confirm each package launches on its platform. GitHub Actions produces the ZIPs, and the SteamPipe upload is a separate step.
- **Draft the upload files.** The SDK at `~/Downloads/sdk` already contains SteamCMD in `tools/ContentBuilder/builder_osx` and VDF examples in `tools/ContentBuilder/scripts`. Use one app build VDF and two depot VDFs with placeholder IDs. Map each unpacked bundle’s contents recursively to its depot root, with `Wayshrine.exe` at the Windows root and the intact `Wayshrine.app` at the Mac root. The game’s native Steam libraries are already bundled by the packager. [SteamPipe setup](https://partner.steamgames.com/doc/sdk/uploading)
- **Get store and achievement assets ready.** Prepare capsule and library art, gameplay screenshots, a gameplay trailer, English and Japanese store copy, and locked and unlocked icons for the 17 catalog entries. Draft the Content Survey answers while checking the provenance and release rights of shipped assets, including the music and effects documented as generated with ElevenLabs. [Store art specifications](https://partner.steamgames.com/doc/store/assets) · [Valve’s review checklist](https://partner.steamgames.com/doc/store/review_process) · [Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey)

## Once the app is available in Steamworks

1. Create the app and its Windows and macOS depots. Add both depots to the Developer Comp package for testing. Set the OS-specific launch paths to `Wayshrine.exe` and `Wayshrine.app`. Put the real IDs into the VDFs and set `WAYSHRINE_STEAM_APP_ID` for release packaging. [Valve’s initial app setup](https://partner.steamgames.com/doc/sdk/uploading)
2. Configure Auto-Cloud and create all 17 achievement definitions using the sections below. Publish the app configuration so the test builds can use it.
3. Run a SteamPipe preview to inspect file mappings, then upload and assign the build to a password-protected beta branch. Install from the Steam library on each platform and follow the beta checks below. Confirm launching, the overlay, an earned achievement, and a save that syncs in both directions. [SteamPipe previews and uploads](https://partner.steamgames.com/doc/sdk/uploading)
4. Submit the store page for review before submitting the game build. Valve reviews the build on the default branch. For the first release, budget for the Steam Direct waiting period, currently 21 days from paying the app fee, and at least two weeks with a public Coming Soon page. [Steam Direct](https://partner.steamgames.com/steamdirect) · [Release process](https://partner.steamgames.com/doc/store/releasing)

## Steam Cloud

In the app’s **Steam Cloud** settings, set a byte quota (for example, `67108864`) and a file quota of at least one. Configure the following **Auto-Cloud Root Path**, replacing `<AppId>` with the actual numeric ID.

| Field | Value |
| --- | --- |
| Root | `WinAppDataRoaming` |
| Subdirectory | `Wayshrine/steam/<AppId>/{64BitSteamID}` |
| Pattern | `journeys.json` |
| OS Restriction | Cross-Platform |
| Recursive | Off |

Add a **Root Override** for macOS with original root `WinAppDataRoaming`, new root `MacAppSupport`, an empty Add/Replace Path, and Replace Path unchecked. The same file then syncs between `%APPDATA%/Wayshrine/steam/<AppId>/<SteamID64>/journeys.json` on Windows and `~/Library/Application Support/Wayshrine/steam/<AppId>/<SteamID64>/journeys.json` on macOS. Save and publish the configuration. Leave Dynamic Cloud Sync disabled while the game only reads the synced file at launch. [Valve’s Steam Cloud setup](https://partner.steamgames.com/doc/features/cloud)

The file holds all journeys for that Steam account, including progress, last-played slot and position. Preferences stay on the device. If there is no downloaded save, the first Steam account to open the desktop app on that computer can import its existing standalone desktop saves. The standalone copies stay available outside Steam. Existing Steam saves take precedence, and subsequent Steam accounts have their own save directory.

## Achievements

Create one community achievement for each entry in [the achievement catalog](../desktop/steam-achievements.json). Use its key as the Steam **API Name** and its values for the display name and description. Add locked and unlocked icons, then save and publish the definitions. The game reports achievement milestones during play and checks previous progress when a journey is opened. [Valve’s achievement setup](https://partner.steamgames.com/doc/features/achievements)

For a fresh Steamworks setup, use the current catalog as-is. The album uses `LANDMARK_ALBUM`, and `PILGRIMS_WAKE` awards on the first automatic restoration. Existing photo totals still count toward the first-photo achievement.

## Verify on a Steam beta branch

1. Upload both builds and install the beta from the Steam library on Windows. Start a saved journey, restore a shrine, collect a rubbing, and quit through Settings. Check that Steam reports the Cloud status as up to date and that the achievements appear in the library.
2. Sign in to the same account on a Mac with the same beta branch. Launch through Steam and check that the journey, restoration, rubbing, and position carry over. Make another change on the Mac, quit, and check it on Windows.
3. Launch with a different Steam account that can access the beta. Confirm it gets its own journeys. Check that going offline in the signed-in Steam client still allows local saving and that Steam syncs on reconnection.
4. If a file is missing, follow Valve’s `testappcloudpaths <AppId>` procedure and check Steam’s Cloud log. Verify the exact achievement API names and publish status before retesting. [Valve’s testing instructions](https://partner.steamgames.com/doc/features/cloud#testing)
