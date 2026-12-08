# NEXUS OS 7.0

NEXUS OS is a branded Windows desktop workspace. It runs as an application on top of Windows; it is not a replacement operating system or a standalone bootable OS.

## Run in development

1. Install Node.js LTS.
2. Open this folder in PowerShell.
3. Run `npm install`.
4. Run `npm run dev`.

Build a Windows installer with `npm run dist`.

## Included NEXUS applications

- NEXUS Hub
- NEXUS Browser (separate Electron window with secure webviews, Google search, tabs, duplicate/close/reorder, bookmarks, and keyboard shortcuts)
- NEXUS Store (WinGet search and installation, publisher-linked app listings)
- NEXUS Explorer (Desktop, Downloads, Documents, Pictures, Videos, Music; create folders, rename, copy, cut/move, open, and Recycle Bin deletion)
- NEXUS Optimizer (read-only system and storage overview; no unverified FPS claims)
- NEXUS Task Manager (process snapshot with CPU time and memory; process termination is intentionally not exposed)
- NEXUS Settings
- NEXUS Music (local audio playback)
- NEXUS Gallery (local image preview)
- NEXUS Notes
- NEXUS Calculator
- NEXUS Terminal (safe built-in commands; does not execute arbitrary shell input)
- NEXUS Downloads
- NEXUS Security Center (launches Windows Security; Windows remains authoritative)
- NEXUS System Monitor
- NEXUS Chat (offline troubleshooting helper; no live human-agent backend is connected)

## Taskbar

Only NEXUS Browser and NEXUS Store are pinned by default. Pin apps from the Start app launcher or by right-clicking a desktop app. Drag an app from Start onto the taskbar to pin it. Drag pinned taskbar icons to reorder them. Right-click a pinned icon to unpin it. Pin choices are stored locally for the current Windows user.

## File access and safety

NEXUS Explorer is restricted to the current Windows user's Desktop, Downloads, Documents, Pictures, Videos, and Music folders. File deletion sends items to the Windows Recycle Bin and requires confirmation in the UI. NEXUS does not recursively delete arbitrary paths. File copy/move operations are limited to these known user folders.

System information is read from Windows APIs / PowerShell queries. Some telemetry such as per-process live CPU percentage, GPU utilization, network throughput, and in-game FPS is not provided by this version. NEXUS does not claim to improve those values.

## Browser security

The browser uses Electron webviews with context isolation, sandboxing, no Node integration, and no injected preload for remote pages. Only HTTP and HTTPS URLs are navigated. Website content is untrusted and does not receive access to NEXUS IPC.

## Known limitations

- NEXUS is one desktop shell with a single foreground NEXUS app window; it does not yet support multiple simultaneous NEXUS app windows.
- Browser bookmarks are saved locally; a full history/download manager UI and browser extensions are not included yet.
- Live support chat, NEXUS cloud accounts, and a public support website require hosted services and a registered domain.
- App Store ratings are not fabricated; no verified ratings provider is connected.
- The Optimizer is a read-only dashboard. It does not run cleanup or startup tuning actions.
- The Task Manager does not terminate processes, to avoid accidental loss of work or system instability.

## Keyboard shortcuts

- `Ctrl + Space`: open/close Start
- `Ctrl + Shift + B`: open NEXUS Browser
- `Ctrl + Shift + S`: open NEXUS Store
- `Ctrl + Alt + N`: return to NEXUS Hub
- `Alt + 1` through `Alt + 9`: open the first nine NEXUS applications
- Browser: `Ctrl + T` new tab, `Ctrl + W` close tab, `Ctrl + L` focus address bar, `F11` toggle full screen


## NEXUS OS 7.0 update

- Refined desktop icon grid and pointer-capture drag behavior; icon positions persist locally.
- Fixed the browser launcher so opening a URL while NEXUS Browser is already running creates a new browser tab instead of silently ignoring the URL.
- Replaced the synthetic startup chime with a short filtered-noise cinematic whoosh.
- Reworked NEXUS Music as a branded entry point to Spotify's official web player, while retaining local audio playback. Spotify sign-in, catalog playback, and account features remain provided by Spotify.

The NEXUS Store uses WinGet for live package discovery and installation where available. Publisher ratings are not fabricated; verified ratings require a dedicated data provider. The number of catalog cards is not represented as 100+ because a larger curated catalog has not yet been populated.


## App identity

- Product name: NEXUS OS 7.0
- Custom NEXUS icon: `assets/nexus.ico` (Windows installer and shortcuts) and `assets/nexus-icon.png` (preview)
- Electron is an internal runtime dependency only; it is not shown as the product name.


## Chromebook and browser edition (NEXUS OS 7.0.1)

The project now includes an installable Progressive Web App (PWA) edition for ChromeOS, Windows, macOS, and other modern browsers. It uses the same React interface and stores browser-edition preferences and notes locally in that browser.

### Build the web edition

1. Install Node.js LTS on a development computer (not required on the Chromebook to use the finished hosted app).
2. In this folder, run `npm install`.
3. Run `npm run build:web`.
4. Publish the generated `dist/` folder to a static HTTPS host (for example, a static site host you control).
5. Open the HTTPS site in Chrome on the Chromebook. Use the browser's Install app option, or the NEXUS home-screen install prompt when Chrome offers it.

PWA installation requires a secure HTTPS origin (localhost is allowed for development). A school administrator may disable installing apps or block the hosting domain; NEXUS does not bypass school device policies.

### Web-edition limitations

- Windows-only integrations remain in the Windows desktop edition: WinGet installs, native Windows folder management, Windows startup launch, system telemetry, Windows Security launch, and shutdown controls.
- The web edition opens websites in the device browser. It cannot embed every website in its own browser surface because many sites block framing and browser security rules apply. Browser tabs are managed by Chrome itself.
- File selection is user-initiated and limited to files the user chooses. The web edition cannot silently browse the Chromebook filesystem.
- Offline support caches the application shell and previously loaded same-origin assets. External websites and online services still require internet access.
- Local notes, theme, accent, pinned apps, layout, and selected wallpaper are stored in the current browser profile; they do not automatically sync across devices.

The Windows desktop build remains available using `npm run dist` (or `npm run build:windows`).
