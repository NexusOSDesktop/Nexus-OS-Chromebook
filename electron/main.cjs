const { app, BrowserWindow, BrowserView, ipcMain, shell, desktopCapturer, dialog } = require("electron");
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const { pathToFileURL } = require("node:url");

app.setName("NEXUS OS 7.0");
if (process.platform === "win32") app.setAppUserModelId("com.nexusos.desktop");
const { execFile, spawn } = require("node:child_process");

let mainWindow;
let browserWindow;

function runPowerShell(script, timeout = 12000) {
  return new Promise((resolve, reject) => {
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { windowsHide: true, timeout, maxBuffer: 5 * 1024 * 1024, encoding: "utf8" },
      (err, stdout, stderr) => err ? reject(new Error(stderr || err.message)) : resolve(stdout.trim()));
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480, height: 940, minWidth: 1050, minHeight: 680, fullscreen: true,
    backgroundColor: "#f4f6fa", title: "NEXUS OS 7.0", icon: path.join(__dirname, "../assets/nexus-icon.png"), autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  // In development, load the Vite server. In packaged builds, load the built app.
  if (!app.isPackaged) mainWindow.loadURL("http://127.0.0.1:5173");
  else mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
}

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });


function wallpaperDataFromPath(wallpaperPath) {
  if (!wallpaperPath || !fs.existsSync(wallpaperPath)) return null;
  const ext = path.extname(wallpaperPath).toLowerCase();
  const mimeByExt = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".bmp": "image/bmp" };
  const mime = mimeByExt[ext];
  if (!mime) return null;
  const bytes = fs.readFileSync(wallpaperPath);
  if (bytes.length > 18 * 1024 * 1024) return null;
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

function wallpaperSettingsPath() { return path.join(app.getPath("userData"), "nexus-settings.json"); }
function readWallpaperSettings() {
  try { return JSON.parse(fs.readFileSync(wallpaperSettingsPath(), "utf8")); } catch { return {}; }
}

ipcMain.handle("nexus:get-wallpaper", async () => {
  try {
    const customPath = readWallpaperSettings().customWallpaper;
    if (customPath) {
      const customData = wallpaperDataFromPath(customPath);
      if (customData) return customData;
    }
    if (process.platform !== "win32") return null;
    const wallpaperPath = await runPowerShell("(Get-ItemProperty 'HKCU:\\Control Panel\\Desktop' -Name WallPaper).WallPaper");
    return wallpaperDataFromPath(wallpaperPath);
  } catch { return null; }
});

ipcMain.handle("nexus:choose-wallpaper", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Choose a desktop wallpaper",
    properties: ["openFile"],
    filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "bmp"] }]
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const selectedPath = result.filePaths[0];
  const data = wallpaperDataFromPath(selectedPath);
  if (!data) return { ok: false, message: "Choose a supported image smaller than 18 MB." };
  try {
    const settings = readWallpaperSettings();
    settings.customWallpaper = selectedPath;
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(wallpaperSettingsPath(), JSON.stringify(settings, null, 2));
    return { ok: true, data };
  } catch { return { ok: false, message: "The wallpaper could not be saved." }; }
});

ipcMain.handle("nexus:reset-wallpaper", async () => {
  try {
    const settings = readWallpaperSettings();
    delete settings.customWallpaper;
    fs.writeFileSync(wallpaperSettingsPath(), JSON.stringify(settings, null, 2));
    if (process.platform !== "win32") return { ok: true, data: null };
    const wallpaperPath = await runPowerShell("(Get-ItemProperty 'HKCU:\\Control Panel\\Desktop' -Name WallPaper).WallPaper");
    return { ok: true, data: wallpaperDataFromPath(wallpaperPath) };
  } catch { return { ok: false, message: "The default wallpaper could not be restored." }; }
});

ipcMain.handle("nexus:open-external", async (_e, raw) => {
  try {
    const u = new URL(raw);
    if (!["https:", "http:", "steam:", "ubisoft:", "calculator:", "ms-settings:", "windowsdefender:"].includes(u.protocol)) return false;
    await shell.openExternal(raw); return true;
  } catch { return false; }
});
ipcMain.handle("nexus:close-app", () => { app.quit(); return true; });
ipcMain.handle("nexus:minimize", () => { mainWindow?.minimize(); });
ipcMain.handle("nexus:toggle-maximize", () => {
  if (!mainWindow) return false;
  if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
  else mainWindow.setFullScreen(true);
  return mainWindow.isFullScreen();
});
ipcMain.handle("nexus:get-startup", () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle("nexus:set-startup", (_e, enabled) => {
  if (typeof enabled !== "boolean") return false;
  app.setLoginItemSettings({ openAtLogin: enabled, path: app.getPath("exe"), args: app.isPackaged ? [] : [app.getAppPath()] });
  return app.getLoginItemSettings().openAtLogin;
});
ipcMain.handle("nexus:shutdown-windows", async () => {
  if (process.platform !== "win32") return { ok: false, message: "Windows shutdown is only available on Windows." };
  const answer = await dialog.showMessageBox(mainWindow, {
    type: "warning", buttons: ["Cancel", "Shut down"], defaultId: 0, cancelId: 0,
    title: "Shut down Windows?", message: "This will close Windows and all running applications. Save your work first."
  });
  if (answer.response !== 1) return { ok: false, cancelled: true };
  spawn("shutdown.exe", ["/s", "/t", "15"], { windowsHide: true, detached: true, stdio: "ignore" }).unref();
  return { ok: true };
});

ipcMain.handle("nexus:system-info", async () => {
  const cpus = os.cpus();
  let gpu = "Not available";
  let memory = { total: os.totalmem(), free: os.freemem() };
  let disks = [];
  if (process.platform === "win32") {
    try {
      const raw = await runPowerShell(
        "Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name | ConvertTo-Json -Compress"
      );
      const parsed = JSON.parse(raw || "[]");
      gpu = Array.isArray(parsed) ? parsed.join(", ") : parsed;
    } catch {}
    try {
      const raw = await runPowerShell(
        "Get-CimInstance Win32_LogicalDisk -Filter \"DriveType=3\" | Select-Object DeviceID,Size,FreeSpace | ConvertTo-Json -Compress"
      );
      const parsed = JSON.parse(raw || "[]");
      disks = Array.isArray(parsed) ? parsed : [parsed];
    } catch {}
  }
  return {
    platform: process.platform, release: os.release(), arch: os.arch(),
    hostname: os.hostname(), cpu: cpus[0]?.model || "Unknown",
    cores: cpus.length, totalMemory: memory.total, freeMemory: memory.free, gpu, disks
  };
});


ipcMain.handle("nexus:system-status", async () => {
  if (process.platform !== "win32") return { wifi: { connected: false, name: "Unavailable on this platform" }, battery: { present: false, percent: null, charging: false } };
  try {
    const script = `
      $profile = Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object {$_.IPv4Connectivity -ne 'NoTraffic' -or $_.IPv6Connectivity -ne 'NoTraffic'} | Select-Object -First 1 Name,IPv4Connectivity,InterfaceAlias
      $adapter = Get-NetAdapter -ErrorAction SilentlyContinue | Where-Object {$_.Status -eq 'Up' -and ($_.Name -match 'Wi-Fi|Wireless' -or $_.InterfaceDescription -match 'Wi-Fi|Wireless|802.11')} | Select-Object -First 1 Name,Status
      $battery = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1 EstimatedChargeRemaining,BatteryStatus
      $wifiConnected = [bool]$profile -and ([string]$profile.InterfaceAlias -match 'Wi-Fi|Wireless' -or [bool]$adapter)
      @{wifi=@{connected=$wifiConnected;name=if($profile){$profile.Name}else{if($adapter){'Connected'}else{'Not connected'}};interface=if($profile){$profile.InterfaceAlias}else{''}};battery=@{present=[bool]$battery;percent=if($battery){[int]$battery.EstimatedChargeRemaining}else{$null};charging=if($battery){$battery.BatteryStatus -in 2,6,7,8,9}else{$false}}} | ConvertTo-Json -Compress -Depth 4
    `;
    const raw = await runPowerShell(script, 10000);
    return JSON.parse(raw);
  } catch { return { wifi: { connected: false, name: "Status unavailable" }, battery: { present: false, percent: null, charging: false } }; }
});
ipcMain.handle("nexus:open-wifi-settings", async () => { if(process.platform !== "win32") return false; spawn("cmd.exe", ["/c", "start", "", "ms-settings:network-wifi"], {detached:true,stdio:"ignore",windowsHide:true}).unref(); return true; });
ipcMain.handle("nexus:open-sound-settings", async () => { if(process.platform !== "win32") return false; spawn("cmd.exe", ["/c", "start", "", "ms-settings:sound"], {detached:true,stdio:"ignore",windowsHide:true}).unref(); return true; });

ipcMain.handle("nexus:processes", async () => {
  if (process.platform !== "win32") return [];
  try {
    const raw = await runPowerShell(
      "Get-Process | Sort-Object CPU -Descending | Select-Object -First 18 ProcessName,Id,CPU,WorkingSet64 | ConvertTo-Json -Compress"
    );
    const data = JSON.parse(raw || "[]");
    return Array.isArray(data) ? data : [data];
  } catch { return []; }
});

ipcMain.handle("nexus:installed-apps", async () => {
  if (process.platform !== "win32") return [];
  try {
    const script = `
      $paths = @("$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs", "$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs")
      $items = foreach ($p in $paths) { if (Test-Path $p) { Get-ChildItem $p -Filter *.lnk -Recurse -ErrorAction SilentlyContinue | Select-Object -ExpandProperty BaseName } }
      $items | Sort-Object -Unique | ConvertTo-Json -Compress
    `;
    const raw = await runPowerShell(script);
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch { return []; }
});

ipcMain.handle("nexus:open-windows-app", async (_e, id) => {
  const allowed = {
    explorer: ["explorer.exe", []], calculator: ["calc.exe", []],
    terminal: ["wt.exe", []], taskmgr: ["taskmgr.exe", []],
    notepad: ["notepad.exe", []], paint: ["mspaint.exe", []],
    settings: ["cmd.exe", ["/c", "start", "ms-settings:"]],
    control: ["control.exe", []], snipping: ["cmd.exe", ["/c", "start", "ms-screenclip:"]]
  };
  const item = allowed[id];
  if (!item) return { ok: false };
  try { spawn(item[0], item[1], { detached: true, stdio: "ignore", windowsHide: false }).unref(); return { ok: true }; }
  catch { return { ok: false }; }
});

ipcMain.handle("nexus:winget", async (_e, args) => {
  if (process.platform !== "win32") return { ok: false, output: "WinGet is only supported on Windows." };
  if (!Array.isArray(args) || args.some(x => typeof x !== "string")) return { ok: false, output: "Invalid command." };
  const allowed = new Set(["install", "uninstall", "upgrade", "show", "search"]);
  if (!allowed.has(args[0])) return { ok: false, output: "That package action is not allowed." };
  return new Promise(resolve => {
    const child = spawn("winget.exe", args, { windowsHide: true });
    let output = "";
    child.stdout.on("data", d => output += d.toString());
    child.stderr.on("data", d => output += d.toString());
    child.on("error", e => resolve({ ok: false, output: "WinGet could not start. Update App Installer in Microsoft Store. " + e.message }));
    child.on("close", code => resolve({ ok: code === 0, output: output.slice(-12000), code }));
  });
});

ipcMain.handle("nexus:pick-download-folder", async () => {
  const result = await dialog.showOpenDialog(mainWindow, { properties: ["openDirectory", "createDirectory"] });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle("nexus:open-path", async (_e, target) => {
  if (typeof target !== "string") return false;
  const known = {
    downloads: app.getPath("downloads"), documents: app.getPath("documents"),
    desktop: app.getPath("desktop"), pictures: app.getPath("pictures"),
    videos: app.getPath("videos"), music: app.getPath("music")
  };
  const p = known[target];
  if (!p) return false;
  await shell.openPath(p); return true;
});

function nexusKnownRoots() {
  return [app.getPath("desktop"), app.getPath("downloads"), app.getPath("documents"), app.getPath("pictures"), app.getPath("videos"), app.getPath("music")].filter(Boolean).map(p => { try { return fs.realpathSync(path.resolve(p)); } catch { return path.resolve(p); } });
}
function resolveNexusPath(input) {
  const aliases = { desktop: app.getPath("desktop"), downloads: app.getPath("downloads"), documents: app.getPath("documents"), pictures: app.getPath("pictures"), videos: app.getPath("videos"), music: app.getPath("music") };
  if (typeof input !== "string" || !input.trim()) throw new Error("Invalid folder path.");
  const candidate = path.resolve(aliases[input] || input);
  let actual;
  try { actual = fs.realpathSync(candidate); } catch { throw new Error("That file or folder does not exist."); }
  const allowed = nexusKnownRoots().some(root => actual === root || actual.startsWith(root + path.sep));
  if (!allowed) throw new Error("For safety, NEXUS Explorer can only access your Desktop, Downloads, Documents, Pictures, Videos, and Music folders.");
  return actual;
}
ipcMain.handle("nexus:list-files", async (_event, target) => {
  try {
    const dir = resolveNexusPath(target);
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    const items = await Promise.all(entries.map(async entry => {
      if (entry.isSymbolicLink()) return null;
      const full = path.join(dir, entry.name);
      try { const st = await fsp.stat(full); return { name: entry.name, path: full, directory: entry.isDirectory(), size: st.size, modified: st.mtimeMs, extension: path.extname(entry.name).toLowerCase() }; }
      catch { return null; }
    }));
    items.sort((a,b) => Number(b.directory)-Number(a.directory) || a.name.localeCompare(b.name));
    return { ok: true, path: dir, items: items.filter(Boolean) };
  } catch (error) { return { ok: false, message: error.message, items: [] }; }
});
ipcMain.handle("nexus:create-folder", async (_event, target, name) => {
  try {
    const dir = resolveNexusPath(target);
    if (typeof name !== "string" || !name.trim() || name.length > 100 || /[\\/:*?"<>|]/.test(name) || name === "." || name === "..") throw new Error("Enter a valid folder name.");
    await fsp.mkdir(path.join(dir, name.trim())); return { ok: true };
  } catch (error) { return { ok: false, message: error.message }; }
});
ipcMain.handle("nexus:rename-file", async (_event, target, name) => {
  try {
    const file = resolveNexusPath(target);
    if (typeof name !== "string" || !name.trim() || name.length > 180 || /[\\/:*?"<>|]/.test(name) || name === "." || name === "..") throw new Error("Enter a valid file name.");
    const next = path.join(path.dirname(file), name.trim());
    if (!nexusKnownRoots().some(root => next.startsWith(root + path.sep))) throw new Error("That location is not allowed.");
    await fsp.rename(file, next); return { ok: true };
  } catch (error) { return { ok: false, message: error.message }; }
});
ipcMain.handle("nexus:transfer-file", async (_event, source, destination, cut) => {
  try {
    const from = resolveNexusPath(source), toDir = resolveNexusPath(destination);
    const stat = await fsp.stat(from);
    if (!stat.isFile() && !stat.isDirectory()) throw new Error("Unsupported item type.");
    const name = path.basename(from);
    let to = path.join(toDir, name);
    if (path.resolve(from) === path.resolve(to)) throw new Error("Source and destination are the same.");
    try { await fsp.access(to); to = path.join(toDir, `${path.parse(name).name} - Copy${path.extname(name)}`); await fsp.access(to).then(()=>{throw new Error("A copy with that name already exists.")}).catch(e=>{if(e.code!=='ENOENT')throw e;}); } catch (e) { if(e.code!=='ENOENT') throw e; }
    if (cut) await fsp.rename(from, to); else if (stat.isDirectory()) await fsp.cp(from, to, { recursive: true, errorOnExist: true }); else await fsp.copyFile(from, to, fs.constants.COPYFILE_EXCL);
    return { ok: true, path: to };
  } catch (error) { return { ok: false, message: error.message }; }
});
ipcMain.handle("nexus:trash-file", async (_event, target) => {
  try { const file = resolveNexusPath(target); await shell.trashItem(file); return { ok: true }; }
  catch (error) { return { ok: false, message: error.message }; }
});
ipcMain.handle("nexus:open-file", async (_event, target) => {
  try { const file = resolveNexusPath(target); const message = await shell.openPath(file); return { ok: !message, message }; }
  catch (error) { return { ok: false, message: error.message }; }
});
ipcMain.handle("nexus:pick-media", async (_event, kind) => {
  const filters = kind === "audio" ? [{ name: "Audio", extensions: ["mp3","wav","m4a","aac","ogg","flac"] }] : [{ name: "Images", extensions: ["png","jpg","jpeg","webp","gif","bmp"] }];
  const result = await dialog.showOpenDialog(mainWindow, { properties: ["openFile"], filters });
  if (result.canceled || !result.filePaths[0]) return null;
  const file = result.filePaths[0];
  return { name: path.basename(file), path: file, url: pathToFileURL(file).toString() };
});

ipcMain.handle("nexus:get-sources", async () => {
  const sources = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 320, height: 180 } });
  return sources.map(s => ({ id: s.id, name: s.name, thumbnail: s.thumbnail.toDataURL() }));
});

ipcMain.handle("nexus:open-browser", async (_e, rawUrl) => {
  let target;
  try { target = new URL(rawUrl); } catch { return false; }
  if (!["http:", "https:"].includes(target.protocol)) return false;
  if (browserWindow && !browserWindow.isDestroyed()) {
    browserWindow.focus();
    try {
      await browserWindow.webContents.executeJavaScript(
        `window.dispatchEvent(new CustomEvent("nexus-open-url", { detail: ${JSON.stringify(target.toString())} }));`
      );
      return true;
    } catch { /* Recreate the browser if its renderer is no longer responsive. */ }
    try { browserWindow.destroy(); } catch {}
    browserWindow = null;
  }
  browserWindow = new BrowserWindow({
    width: 1320, height: 900, minWidth: 850, minHeight: 600, parent: mainWindow,
    title: "NEXUS Browser · NEXUS OS 7.0", icon: path.join(__dirname, "../assets/nexus-icon.png"), backgroundColor: "#f4f6fa", autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true }
  });
  browserWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F11") { event.preventDefault(); browserWindow.setFullScreen(!browserWindow.isFullScreen()); }
  });
  browserWindow.webContents.on("did-attach-webview", (_event, webContents) => {
    webContents.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown") return;
      if (input.key === "F11") { event.preventDefault(); browserWindow?.setFullScreen(!browserWindow.isFullScreen()); }
      if (input.control && input.key.toLowerCase() === "t") { event.preventDefault(); browserWindow?.webContents.executeJavaScript("window.dispatchEvent(new CustomEvent(\"nexus-shortcut\",{detail:\"new-tab\"}))"); }
      if (input.control && input.key.toLowerCase() === "w") { event.preventDefault(); browserWindow?.webContents.executeJavaScript("window.dispatchEvent(new CustomEvent(\"nexus-shortcut\",{detail:\"close-tab\"}))"); }
      if (input.control && input.key.toLowerCase() === "l") { event.preventDefault(); browserWindow?.webContents.executeJavaScript("window.dispatchEvent(new CustomEvent(\"nexus-shortcut\",{detail:\"focus-address\"}))"); }
    });
  });
  browserWindow.webContents.on("will-attach-webview", (_event, webPreferences) => {
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.webSecurity = true;
    delete webPreferences.preload;
  });
  browserWindow.on("closed", () => { browserWindow = null; });
  await browserWindow.loadFile(path.join(__dirname, "browser.html"), { query: { url: target.toString() } });
  return true;
});
