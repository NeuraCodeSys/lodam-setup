// Optional local integration proof using public binaries and an isolated client/profile.
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { join, dirname, basename } from "node:path";
import { tmpdir } from "node:os";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { install, runClient } from "../lib/install.mjs";
import { startLocalSetup, setupProfile } from "../lib/startup.mjs";
import { openSetup } from "../lib/browser.mjs";
assert.equal(process.env.LODAM_SYNTHETIC_FIXTURE, "1");
const root = process.env.LODAM_PUBLIC_TEST_ROOT;
assert.equal(dirname(root), tmpdir());
assert.match(basename(root), /^lodam-public-install-[A-Za-z0-9._-]+$/);
await assert.rejects(fs.stat(root), { code: "ENOENT" });
await fs.mkdir(root, { mode: 0o700 });
const cli = process.env.LODAM_CLAUDE_CLI;
assert.ok(cli);
const config = join(root, "client"),
  profile = join(root, "profile");
await fs.mkdir(config, { mode: 0o700 });
await fs.mkdir(profile, { mode: 0o700 });
const exec = promisify(execFile);
const runner = (command, args, options) =>
  exec(command === "claude" ? cli : command, args, {
    ...options,
    cwd: root,
    env: {
      ...process.env,
      ...options.env,
      CLAUDE_CONFIG_DIR: config,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    },
  });
const run = (client, args) => runClient(client, args, process.platform, runner);
let child,
  owner,
  registered = false;
try {
  const release = JSON.parse(
    await fs.readFile(new URL("../release.json", import.meta.url)),
  );
  const result = await install(
    { release, client: "claude", root: join(root, "cache") },
    {
      runClient: run,
      beforeRegister: (command) =>
        startLocalSetup(
          command,
          { home: profile },
          {
            spawn: (...parameters) => {
              owner = spawn(...parameters);
              return owner;
            },
            launch: async () => {},
          },
        ),
      serverArgs: setupProfile(profile).args,
    },
  );
  registered = true;
  let found = false;
  for (const name of await fs.readdir(config, { recursive: true })) {
    const file = join(config, name);
    if (!name.endsWith(".json") || !(await fs.stat(file)).isFile()) continue;
    try {
      const value = JSON.parse(await fs.readFile(file, "utf8"));
      if (value.mcpServers?.["lodam-setup"]?.command === result.command) {
        assert.deepEqual(value.mcpServers["lodam-setup"].args, result.args);
        // Synthetic fixture only: acknowledge this new temporary folder and isolate
        // the Java profile. Customer bootstrap never changes client trust or env.
        value.projects ??= {};
        value.projects[root] = {
          ...value.projects[root],
          hasTrustDialogAccepted: true,
        };
        await fs.writeFile(file, JSON.stringify(value), { mode: 0o600 });
        found = true;
      }
    } catch (error) {
      if (error instanceof assert.AssertionError) throw error;
    }
  }
  assert.equal(found, true);
  console.log(
    "PASS public package: anonymous download, pinned checksum, native extraction and actual Claude CLI registration.",
  );
  const health = await runner("claude", ["mcp", "list"], {
    env: {
      JAVA_TOOL_OPTIONS: "-Djava.awt.headless=true -Duser.home=" + profile,
    },
    maxBuffer: 1024 * 1024,
    timeout: 60000,
  });
  await fs.writeFile(
    "/tmp/lodam-public-health.txt",
    health.stdout + "\n" + health.stderr,
    { mode: 0o600 },
  );
  assert.ok(health.stdout.includes("lodam-setup"));
  assert.ok(
    /[✓✔]\s+Connected\b/.test(health.stdout),
    "Actual Claude must report the installed MCP connected.",
  );
  await openSetup(
    { profile: join(profile, ".lodam") },
    { launch: async () => {} },
  );
  console.log(
    "PASS actual Claude CLI health check: the installed native MCP connected without a model key.",
  );
  child = spawn(result.command, result.args, {
    env: {
      ...process.env,
      JAVA_TOOL_OPTIONS: "-Djava.awt.headless=true -Duser.home=" + profile,
    },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const errors = await fs.open(join(root, "private-process.log"), "wx", 0o600);
  child.stderr.pipe(errors.createWriteStream());
  const lines = createInterface({ input: child.stdout });
  const pending = new Map();
  let sequence = 0;
  lines.on("line", (line) => {
    try {
      const message = JSON.parse(line);
      const waiter = pending.get(message.id);
      if (waiter) {
        pending.delete(message.id);
        clearTimeout(waiter.timer);
        message.error
          ? waiter.reject(
              Error("Native protocol rejected the synthetic request"),
            )
          : waiter.resolve(message.result);
      }
    } catch {
      for (const waiter of pending.values())
        waiter.reject(Error("Unexpected non-protocol output"));
    }
  });
  function request(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(Error("Native protocol timed out"));
      }, 20000);
      pending.set(id, { resolve, reject, timer });
      child.stdin.write(
        JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
      );
    });
  }
  const hello = await request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "synthetic-public-release-check", version: "1.0.0" },
  });
  assert.equal(hello.protocolVersion, "2025-06-18");
  child.stdin.write(
    JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) +
      "\n",
  );
  const tools = await request("tools/list", {});
  assert.equal(tools.tools.length, 6);
  const status = await request("tools/call", {
    name: "setup_status",
    arguments: {},
  });
  assert.equal(status.structuredContent.status, "NEEDS_LOCAL_APPROVAL");
  const denied = await request("tools/call", {
    name: "setup_apply",
    arguments: { reference: status.structuredContent.reference },
  });
  assert.equal(denied.structuredContent.status, "NEEDS_LOCAL_APPROVAL");
  for (const value of [hello, tools, status, denied])
    assert.equal(JSON.stringify(value).includes(root), false);
  const channel = join(profile, ".lodam/setup-channel.json");
  assert.ok((await fs.stat(channel)).isFile());
  const disconnected = new Promise((resolve) => child.once("exit", resolve));
  child.stdin.end();
  await disconnected;
  await openSetup(
    { profile: join(profile, ".lodam") },
    { launch: async () => {} },
  );
  await run("claude", ["mcp", "remove", "--scope", "user", "lodam-setup"]);
  registered = false;
  console.log(
    "PASS public standalone setup: ready before client registration, six tools, approval denial, private output and client removal; browser still responds after client disconnect. No model account/key was used.",
  );
  if (process.env.LODAM_NATIVE_BROWSER_HARNESS) {
    const harness = process.env.LODAM_NATIVE_BROWSER_HARNESS;
    await exec(process.execPath, [harness], {
      cwd: dirname(dirname(harness)),
      timeout: 600000,
      maxBuffer: 1024 * 1024,
      env: {
        ...process.env,
        LODAM_NATIVE_AUTO_MCP: "1",
        LODAM_NATIVE_EXISTING_SETUP: "1",
        LODAM_NATIVE_EXECUTABLE: result.command,
        LODAM_NATIVE_CHANNEL: join(profile, ".lodam/setup-channel.json"),
        LODAM_NATIVE_TEST_HOME: process.env.LODAM_PUBLIC_NATIVE_HOME,
        LODAM_NATIVE_FACTORS: process.env.LODAM_PUBLIC_NATIVE_FACTORS,
        LODAM_NATIVE_VERIFY_CLEANUP: "1",
        LODAM_NATIVE_VERIFY_RESTART: "1",
      },
    });
    console.log(
      "PASS full MCP-driven native installation from the public package: owner MFA, handover, installer removal and ordinary restart.",
    );
  }
} finally {
  if (child && child.exitCode === null) {
    child.stdin.end();
    child.kill("SIGTERM");
  }
  if (registered)
    await run("claude", [
      "mcp",
      "remove",
      "--scope",
      "user",
      "lodam-setup",
    ]).catch(() => {});
  if (owner && owner.exitCode === null) {
    owner.ref();
    const stopped = new Promise((resolve) => owner.once("exit", resolve));
    owner.kill("SIGTERM");
    await stopped;
  }
  await fs.rm(root, { recursive: true, force: true });
}
