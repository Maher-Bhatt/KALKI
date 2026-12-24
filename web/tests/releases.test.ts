import assert from "node:assert/strict";
import test from "node:test";
import {
  isAllowedReleaseAsset,
  isMetadataReleaseAsset,
  parseLatestYmlFilename,
  RELEASES_LATEST_BASE,
  RELEASES_REPO,
  releaseAssetUrl,
} from "../lib/releases.ts";

test("release asset allowlist blocks traversal and unknown files", () => {
  assert.equal(isAllowedReleaseAsset("latest.yml"), true);
  assert.equal(isAllowedReleaseAsset("beta.yml"), true);
  assert.equal(isAllowedReleaseAsset("SHA256SUMS.txt"), true);
  assert.equal(isAllowedReleaseAsset("KALKI-2.5.0-win-x64.exe"), true);
  assert.equal(isAllowedReleaseAsset("KALKI-2.5.0-win-x64.exe.blockmap"), true);
  assert.equal(isAllowedReleaseAsset("KALKI-2.4.6-win-x64.msi"), true);

  assert.equal(isAllowedReleaseAsset("../secrets.env"), false);
  assert.equal(isAllowedReleaseAsset("foo/KALKI-2.5.0-win-x64.exe"), false);
  assert.equal(isAllowedReleaseAsset("evil.exe"), false);
  assert.equal(isAllowedReleaseAsset("KALKI-2.5.0-win-x64.zip"), false);
});

test("releaseAssetUrl routes versioned binaries to pinned tags in public releases repo", () => {
  assert.equal(
    releaseAssetUrl("latest.yml"),
    `${RELEASES_LATEST_BASE}/latest.yml`,
  );
  assert.equal(
    releaseAssetUrl("KALKI-2.5.0-win-x64.exe"),
    `https://github.com/${RELEASES_REPO}/releases/download/v2.5.0/KALKI-2.5.0-win-x64.exe`,
  );
  assert.equal(
    releaseAssetUrl("KALKI-2.4.6-win-x64.exe.blockmap"),
    `https://github.com/${RELEASES_REPO}/releases/download/v2.4.6/KALKI-2.4.6-win-x64.exe.blockmap`,
  );
  assert.equal(isMetadataReleaseAsset("latest.yml"), true);
  assert.equal(isMetadataReleaseAsset("KALKI-2.5.0-win-x64.exe"), false);
  assert.throws(() => releaseAssetUrl("package.json"));
});

test("parseLatestYmlFilename extracts safe installer path from electron-updater YAML", () => {
  const yml = [
    "version: 2.5.0",
    "files:",
    "  - url: KALKI-2.5.0-win-x64.exe",
    "path: KALKI-2.5.0-win-x64.exe",
    "sha512: abc==",
  ].join("\n");
  assert.equal(parseLatestYmlFilename(yml), "KALKI-2.5.0-win-x64.exe");
  assert.equal(parseLatestYmlFilename("path: ../evil.exe\n"), null);
});
