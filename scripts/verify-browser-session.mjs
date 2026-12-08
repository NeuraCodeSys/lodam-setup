// Optional real-companion proof; synthetic manifest, no provisioning or customer data.
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { openSetup } from "../lib/browser.mjs";
assert.equal(process.env.LODAM_SYNTHETIC_FIXTURE, "1");
const java = process.env.LODAM_JAVA_BINARY,
  jar = process.env.LODAM_INSTALLER_JAR;
assert.ok(java && jar);
const root = await fs.mkdtemp(join(tmpdir(), "lodam-browser-companion-"));
const profile = join(root, "profile"),
  payload = join(root, "payload");
await fs.mkdir(profile, { mode: 0o700 });
await fs.mkdir(payload, { mode: 0o700 });
await fs.copyFile(jar, join(payload, "lodam-installer.jar"));
await fs.writeFile(
  join(payload, "bundle.json"),
  JSON.stringify({
    format: "1",
    sourceCommit: "0".repeat(40),
    platform: "linux-x64",
    files: [{ path: "synthetic-unused", sha256: "0".repeat(64) }],
  }),
  { mode: 0o600 },
);
const child = spawn(
  java,
  [
    "-Djava.awt.headless=true",
    "-Duser.home=" + profile,
    "-Dlodam.bundle=" + payload,
    "-jar",
    join(payload, "lodam-installer.jar"),
    "--mcp",
  ],
  { stdio: ["pipe", "ignore", "pipe"] },
);
child.stderr.resume();
const channel = join(profile, ".lodam/setup-channel.json");
try {
  for (let i = 0; i < 100; i++) {
    try {
      await fs.stat(channel);
      break;
    } catch {
      await delay(100);
    }
  }
  let opened = 0;
  assert.deepEqual(
    await openSetup(
      { profile: join(profile, ".lodam") },
      { launch: async () => opened++ },
    ),
    { status: "OPENED" },
  );
  assert.equal(opened, 1);
  child.stdin.end();
  for (let i = 0; i < 100; i++) {
    try {
      await fs.stat(channel);
    } catch {
      break;
    }
    await delay(100);
  }
  await assert.rejects(
    openSetup(
      { profile: join(profile, ".lodam") },
      { launch: async () => opened++ },
    ),
    { code: "SESSION_UNAVAILABLE" },
  );
  assert.equal(opened, 1);
  console.log(
    "PASS real companion: current owner browser endpoint verified; stale/closed session rejected; no private URL printed.",
  );
} finally {
  if (child.exitCode === null) {
    child.stdin.end();
    child.kill("SIGTERM");
  }
  await fs.rm(root, { recursive: true, force: true });
}
