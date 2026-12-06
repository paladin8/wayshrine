# Wayshrine Steamworks drafts

## SteamPipe

Set the GitHub Actions repository variable `WAYSHRINE_STEAM_APP_ID` to the real App ID before running the Desktop release workflow. Unpack the resulting release artifacts so that `content/windows/Wayshrine.exe` and `content/macos/Wayshrine.app` sit beside the rest of their respective bundle files. Paths are relative to this directory. Keep the Mac app bundle intact and stage the full Windows folder.

Replace `REPLACE_APP_ID`, `REPLACE_WINDOWS_DEPOT_ID`, and `REPLACE_MAC_DEPOT_ID` in `steampipe/` with the IDs from your Steamworks app. Run SteamCMD from the SDK. At its interactive prompt, sign in with your build account and run `run_app_build` followed by the absolute path to `steampipe/app_build.vdf`. The draft enables `Preview` to produce a manifest for checking file mappings. Set it to `0` when you intend to upload. Assign the uploaded build to your private beta in Steamworks.

Set the Windows launch option to `Wayshrine.exe` and the macOS launch option to `Wayshrine.app`. See the [integration checklist](../docs/steam.md) for configuring Cloud saves and testing the beta. [Valve’s SteamPipe instructions](https://partner.steamgames.com/doc/sdk/uploading)

## Store and achievements

- Copy the English and Japanese drafts from [store-copy.md](store-copy.md) into the matching store languages. Review the [Content Survey draft](content-survey.md) against the release build before submitting.
- Enable English and Japanese in the Achievements editor. Import both CSVs in `achievements/` along with the 34 PNG icons in `achievements/icons/`. Review the pending changes, save them, and publish the achievement configuration for testing. The active catalog in the game defines the 17 API names. [Valve’s achievement import guide](https://partner.steamgames.com/doc/features/achievements/ach_guide#bulk_import_export)
- Use the `capsules/`, `library/`, `client/`, `screenshots/`, and `trailer/` folders for the corresponding Steamworks fields. Mark the trailer as gameplay.

## Draft minimum system requirements

| Field | Windows | macOS |
| --- | --- | --- |
| OS | Windows 10 (22H2) or Windows 11, 64-bit | macOS 13 Ventura or later |
| Processor | Intel Core i5-1135G7, AMD Ryzen 5 4500U, or equivalent | Apple M1 or a 2018 Intel Core i5 Mac |
| Memory | 8 GB RAM | 8 GB RAM |
| Graphics | Intel Iris Xe (80 EU), AMD Radeon Graphics in the Ryzen 5 4500U, or equivalent with hardware-accelerated WebGL 2 | Built-in graphics with hardware-accelerated WebGL 2 |
| Storage | 1 GB available space | 1 GB available space |

The hardware and storage figures are estimates. Before publishing them, check the installed depot sizes and play the desktop builds at 1280 × 720 on Low graphics on a comparable Windows laptop and Intel Mac. The macOS floor comes from the bundled Electron runtime. [Electron platform requirements](https://www.electronjs.org/blog/electron-44-0#removed-macos-12-support) · [Three.js renderer requirements](https://threejs.org/docs/pages/WebGLRenderer)

## Media files

| Steamworks field | File | Size |
| --- | --- | --- |
| Header capsule | `capsules/header.jpg` | 920 × 430 |
| Small capsule | `capsules/small.jpg` | 462 × 174 |
| Main capsule | `capsules/main.jpg` | 1232 × 706 |
| Vertical capsule | `capsules/vertical.jpg` | 748 × 896 |
| Library capsule | `library/capsule.jpg` | 600 × 900 |
| Library header | `library/header.jpg` | 920 × 430 |
| Library hero | `library/hero.jpg` | 3840 × 1240 |
| Library logo | `library/logo.png` | Transparent PNG, 1280 px wide |
| Community and client app icon | `client/app-icon.jpg` | 184 × 184 |
| Shortcut icon | `client/shortcut.png` or `client/shortcut.ico` | 256 × 256 |
| macOS application icon | `client/wayshrine.icns` | Multi-resolution |
| Screenshots | `screenshots/01-*.png` through `screenshots/06-*.png` | 1920 × 1080 |
| Gameplay trailer | `trailer/wayshrine-gameplay-draft.mp4` | 1920 × 1080, 30 fps H.264 with stereo AAC |
| Trailer poster | `trailer/poster.png` | 1920 × 1080 |

Preview the trailer in Steamworks before submitting. Use the first five screenshots for gameplay and the sixth for the travel journal. Keep `achievements-preview.png` for review. Upload the individual icons in `achievements/icons/`.

[Valve store assets](https://partner.steamgames.com/doc/store/assets/standard) · [Valve library assets](https://partner.steamgames.com/doc/store/assets/libraryassets) · [Valve client and community assets](https://partner.steamgames.com/doc/store/assets/community) · [Valve trailer guidance](https://partner.steamgames.com/doc/store/trailer)

## About This Game screenshots

Upload the images in `about-this-game/` through Steamworks **Description → Upload Custom Image** and place each below its matching heading. For Japanese, use the localized version of the rubbing screenshot. Each PNG is 1170 pixels wide. [Valve’s guide to description assets](https://partner.steamgames.com/doc/store/page/assets)

| Store heading | Screenshot | Suggested alt text |
| --- | --- | --- |
| Famous Japanese landmarks | `01-famous-japanese-landmarks.png` | The traveller approaches Himeji Castle among flowering trees. |
| Traverse a variety of biomes | `02-traverse-a-variety-of-biomes.png` | The traveller takes a wooden skiff across turquoise water. |
| Keep what you find | `03-keep-what-you-find.png` | Bashō’s old pond haiku appears as the traveller reads an inscription by the water. |
| Procedurally generated world | `04-procedurally-generated-world.png` | Snowy hills slope toward the water in a wide view of the world. |

For the Japanese rubbing screenshot, use `03-keep-what-you-find-ja.png` with alt text 「水辺の碑文を読むと、芭蕉の古池の句が浮かび上がる。」
