const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("miraveilDesktop", {
  platform: process.platform,
  version: "0.1.0",
  target: process.env.MIRAVEIL_URL || "https://miraveil.vercel.app",
});
