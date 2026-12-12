const { app, BrowserWindow, shell, Menu, dialog } = require("electron");
const path = require("node:path");
const { checkForUpdate } = require("./update");

const TARGET = process.env.MIRAVEIL_URL || "https://miraveil.vercel.app";

function offlinePage(message) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Miraveil</title>
  <style>
    html,body{height:100%;margin:0;background:#05050a;color:#ececf5;font-family:Segoe UI,sans-serif;display:grid;place-items:center}
    .card{max-width:520px;padding:36px;border:1px solid rgba(255,255,255,.1);border-radius:20px;background:#0b0c12;text-align:center}
    h1{font-size:26px;letter-spacing:-.02em;margin:18px 0 8px}p{color:#9a9ab0;font-size:14px;line-height:1.6}
    code{color:#22d3ee;background:rgba(34,211,238,.08);padding:2px 6px;border-radius:6px}
    a{color:#8b5cf6}
  </style></head><body><div class="card">
    <svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="none" stroke="#8b5cf6" stroke-opacity=".5"/>
    <path d="M45 17a21 21 0 1 0 0 30 24 24 0 0 1 0-30z" fill="#22d3ee"/></svg>
    <h1>Miraveil cannot reach the platform</h1>
    <p>${message}</p>
    <p>Start the web app with <code>npm start</code> in the <code>afterhour</code> folder, then reopen this app.</p>
    <p><a href="${TARGET}">Try again</a></p>
  </div></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

let updateChecked = false;

async function promptForUpdate(win) {
  if (updateChecked) return;
  updateChecked = true;
  try {
    const update = await checkForUpdate({ currentVersion: app.getVersion(), baseUrl: TARGET });
    if (!update) return;
    const result = await dialog.showMessageBox(win, {
      type: "info",
      title: "Miraveil update",
      message: `Version ${update.version} is ready`,
      detail: "Open the download page to get the new build.",
      buttons: ["Download", "Later"],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (result.response === 0) await shell.openExternal(update.url);
  } catch {
    // An offline start or a bad version file must never block the app.
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: "#05050a",
    title: "Miraveil",
    icon: path.join(__dirname, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.loadURL(TARGET).catch(() => win.loadURL(offlinePage(`The address ${TARGET} did not load.`)));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http")) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("did-fail-load", () => {
    win.loadURL(offlinePage(`The address ${TARGET} did not respond.`));
  });
  win.webContents.on("did-finish-load", () => void promptForUpdate(win));
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
