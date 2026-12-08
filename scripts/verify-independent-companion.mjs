// Real companion lifecycle, synthetic manifest only; no provisioning or model account.
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createInterface } from "node:readline";
import { Agent, request } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { startLocalSetup, setupProfile } from "../lib/startup.mjs";
import { openSetup } from "../lib/browser.mjs";
assert.equal(process.env.LODAM_SYNTHETIC_FIXTURE, "1");
const java = process.env.LODAM_JAVA_BINARY,
  jar = process.env.LODAM_INSTALLER_JAR;
assert.ok(java && jar);
const root = await fs.mkdtemp(join(tmpdir(), "lodam-independent-companion-"));
const home = join(root, "Owner name"),
  payload = join(root, "payload");
await fs.mkdir(home, { mode: 0o700 });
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
const launcher = join(root, "LoDAMSetup");
await fs.writeFile(launcher, "synthetic launcher placeholder", { mode: 0o700 });
let ownerPid;
const clients = [];
let opened = 0;
function bridge() {
  const child = spawn(
    java,
    ["-jar", join(payload, "lodam-installer.jar"), ...setupProfile(home).args],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
  clients.push(child);
  child.stderr.resume();
  const lines = createInterface({ input: child.stdout }),
    pending = new Map();
  let sequence = 0;
  lines.on("line", (line) => {
    const message = JSON.parse(line),
      waiter = pending.get(message.id);
    if (waiter) {
      pending.delete(message.id);
      clearTimeout(waiter.timer);
      message.error
        ? waiter.reject(Error("Protocol call unavailable"))
        : waiter.resolve(message.result);
    }
  });
  function call(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++sequence,
        timer = setTimeout(
          () => reject(Error("Protocol response timeout")),
          5000,
        );
      pending.set(id, { resolve, reject, timer });
      child.stdin.write(
        JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
      );
    });
  }
  return {
    child,
    call,
    async ready() {
      await call("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "synthetic-independent-client", version: "1" },
      });
      child.stdin.write(
        JSON.stringify({
          jsonrpc: "2.0",
          method: "notifications/initialized",
        }) + "\n",
      );
    },
  };
}
const agent = new Agent({ keepAlive: true, proxyEnv: {} });
try {
  const startupModule = new URL("../lib/startup.mjs", import.meta.url).href;
  const program =
    "import {spawn} from 'node:child_process'; import {startLocalSetup} from " +
    JSON.stringify(startupModule) +
    ";" +
    "const result=await startLocalSetup(" +
    JSON.stringify(join(root, "LoDAMSetupMCP")) +
    ",{home:" +
    JSON.stringify(home) +
    "},{spawn:(file,args,options)=>spawn(" +
    JSON.stringify(java) +
    "," +
    JSON.stringify([
      "-Dlodam.bundle=" + payload,
      "-jar",
      join(payload, "lodam-installer.jar"),
    ]) +
    ",options),launch:async()=>{}}); console.log(JSON.stringify(result));";
  const bootstrap = await promisify(execFile)(
    process.execPath,
    ["--input-type=module", "-e", program],
    { timeout: 30000 },
  );
  assert.deepEqual(JSON.parse(bootstrap.stdout), {
    status: "READY",
    reused: false,
  });
  ownerPid = JSON.parse(
    await fs.readFile(join(home, ".lodam/bootstrap-owner.json")),
  ).pid;
  process.kill(ownerPid, 0);
  await openSetup(
    { profile: join(home, ".lodam") },
    { launch: async () => opened++ },
  );
  assert.equal(opened, 1);
  assert.deepEqual(
    await startLocalSetup(
      join(root, "LoDAMSetupMCP"),
      { home },
      { launch: async () => {} },
    ),
    { status: "READY", reused: true },
  );
  const first = bridge();
  await first.ready();
  assert.equal((await first.call("tools/list", {})).tools.length, 6);
  const privateChannel = JSON.parse(
    await fs.readFile(join(home, ".lodam/setup-channel.json")),
  );
  for (let i = 0; i < 600; i++)
    await new Promise((resolve, reject) => {
      const url = new URL(privateChannel.mcpEndpoint);
      const call = request(
        {
          hostname: "127.0.0.1",
          port: url.port,
          path: "/mcp",
          method: "POST",
          agent,
          headers: {
            Authorization: "Bearer " + privateChannel.mcpToken,
            "Content-Type": "application/json",
          },
        },
        (response) => {
          let body = "";
          response.on("data", (chunk) => {
            body += chunk;
          });
          response.on("end", () => {
            try {
              assert.ok(JSON.parse(body).result);
              resolve();
            } catch (error) {
              reject(error);
            }
          });
        },
      );
      call.on("error", reject);
      call.end(
        JSON.stringify({ jsonrpc: "2.0", id: "keepalive", method: "ping" }),
      );
    });
  assert.equal(
    (await first.call("tools/call", { name: "setup_status", arguments: {} }))
      .structuredContent.status,
    "NEEDS_LOCAL_APPROVAL",
  );
  first.child.stdin.end();
  await new Promise((resolve) => first.child.once("exit", resolve));
  await openSetup(
    { profile: join(home, ".lodam") },
    { launch: async () => opened++ },
  );
  assert.equal(opened, 2);
  const second = bridge();
  await second.ready();
  assert.equal(
    (await second.call("tools/call", { name: "setup_status", arguments: {} }))
      .structuredContent.status,
    "NEEDS_LOCAL_APPROVAL",
  );
  second.child.stdin.end();
  await new Promise((resolve) => second.child.once("exit", resolve));
  process.kill(ownerPid, 0);
  console.log(
    "PASS independent companion: bootstrap caller exited, standalone owner stays ready, space-containing profile, 600 keepalives, client disconnect/reconnect and browser remains reachable.",
  );
} finally {
  agent.destroy();
  for (const child of clients)
    if (child.exitCode === null) {
      child.stdin.end();
      child.kill("SIGTERM");
    }
  if (ownerPid) {
    try {
      process.kill(ownerPid, "SIGTERM");
    } catch {}
    for (let i = 0; i < 100; i++) {
      try {
        await fs.stat(join(home, ".lodam/setup-channel.json"));
      } catch {
        break;
      }
      await delay(100);
    }
  }
  await fs.rm(root, { recursive: true, force: true });
}
