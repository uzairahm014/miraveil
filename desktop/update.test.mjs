import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { compareVersions, parseVersion, checkForUpdate } = require("./update.js");

test("parses a three-part version", () => {
  assert.deepEqual(parseVersion("0.2.1"), [0, 2, 1]);
  assert.equal(parseVersion("0.2"), null);
  assert.equal(parseVersion("v0.2.1"), null);
});

test("compares versions in order", () => {
  assert.equal(compareVersions("0.2.1", "0.2.0"), 1);
  assert.equal(compareVersions("0.2.0", "0.2.1"), -1);
  assert.equal(compareVersions("0.2.1", "0.2.1"), 0);
  assert.equal(compareVersions("1.0.0", "0.9.9"), 1);
});

test("reports a newer version and the download page", async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ version: "0.2.1", notes: "New build" }), { status: 200 });
  const update = await checkForUpdate({ currentVersion: "0.2.0", baseUrl: "https://miraveil.vercel.app", fetchImpl });
  assert.equal(update.version, "0.2.1");
  assert.equal(update.url, "https://miraveil.vercel.app/download");
});

test("stays quiet when the app is current or newer", async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ version: "0.2.1" }), { status: 200 });
  assert.equal(await checkForUpdate({ currentVersion: "0.2.1", baseUrl: "https://miraveil.vercel.app", fetchImpl }), null);
  assert.equal(await checkForUpdate({ currentVersion: "0.3.0", baseUrl: "https://miraveil.vercel.app", fetchImpl }), null);
});

test("stays quiet on a bad response", async () => {
  const fail = async () => new Response("nope", { status: 404 });
  const badJson = async () => new Response("{", { status: 200 });
  const badVersion = async () => new Response(JSON.stringify({ version: "latest" }), { status: 200 });
  const offline = async () => {
    throw new Error("offline");
  };
  assert.equal(await checkForUpdate({ currentVersion: "0.2.0", baseUrl: "https://x.test", fetchImpl: fail }), null);
  assert.equal(await checkForUpdate({ currentVersion: "0.2.0", baseUrl: "https://x.test", fetchImpl: badJson }), null);
  assert.equal(await checkForUpdate({ currentVersion: "0.2.0", baseUrl: "https://x.test", fetchImpl: badVersion }), null);
  assert.equal(await checkForUpdate({ currentVersion: "0.2.0", baseUrl: "https://x.test", fetchImpl: offline }), null);
});
