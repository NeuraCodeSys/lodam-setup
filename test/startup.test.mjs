import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { EventEmitter } from "node:events";
import {
  setupLauncher,
  setupProfile,
  startLocalSetup,
} from "../lib/startup.mjs";
import { install } from "../lib/install.mjs";
const url = new URL("http://127.0.0.1:4444/#session=" + "a".repeat(43));
async function fixture(t) {
  const root = await fs.mkdtemp(join(tmpdir(), "lodam-startup-test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const gui = join(root, "LoDAMSetup");
  await fs.writeFile(gui, "synthetic", { mode: 0o700 });
  return { root, command: join(root, "LoDAMSetupMCP") };
}
function child(event = "spawn", exitCode = null) {
  const value = new EventEmitter();
  value.pid = process.pid;
  value.exitCode = exitCode;
  value.signalCode = null;
  value.unrefCalled = false;
  value.killed = false;
  value.unref = () => {
    value.unrefCalled = true;
  };
  value.kill = () => {
    value.killed = true;
  };
  queueMicrotask(() => value.emit(event));
  return value;
}
test("native launchers and binding arguments are fixed per platform", () => {
  assert.equal(setupLauncher("/tmp/app/LoDAMSetupMCP"), "/tmp/app/LoDAMSetup");
  assert.equal(
    setupLauncher("/tmp/app/LoDAMSetupMCP.exe"),
    "/tmp/app/LoDAMSetup.exe",
  );
  assert.throws(() => setupLauncher("/tmp/app/arbitrary"), {
    code: "INVALID_LAUNCHER",
  });
  assert.equal(
    setupProfile("/tmp/owner").args[0],
    "--native-mcp-stdio=/tmp/owner/.lodam/setup-channel.json",
  );
  for (const value of ["", '/tmp/quote"owner', "/tmp/new\nline"])
    assert.throws(() => setupProfile(value), { code: "UNSUPPORTED_PROFILE" });
});
test("standalone process becomes ready before browser launch and is detached from the caller", async (t) => {
  const { root, command } = await fixture(t);
  let checks = 0,
    proc,
    options,
    opened = false;
  const result = await startLocalSetup(
    command,
    { home: root },
    {
      current: async () => (++checks < 3 ? null : url),
      spawn: (file, args, opts) => {
        assert.equal(file, join(root, "LoDAMSetup"));
        assert.deepEqual(args, []);
        options = opts;
        return (proc = child());
      },
      launch: async () => {
        opened = true;
        assert.ok(checks >= 3);
      },
    },
  );
  assert.deepEqual(result, { status: "READY", reused: false });
  assert.equal(options.detached, true);
  assert.equal(options.stdio, "ignore");
  assert.ok(
    options.env.JAVA_TOOL_OPTIONS.includes('-Duser.home="' + root + '"'),
  );
  assert.equal(options.env.JDK_JAVA_OPTIONS, "");
  assert.equal(proc.unrefCalled, true);
  assert.equal(proc.killed, false);
  assert.equal(opened, true);
});
test("existing healthy controller is reused and its authority is never replaced", async (t) => {
  const { root, command } = await fixture(t);
  let launched = 0;
  const result = await startLocalSetup(
    command,
    { home: root },
    {
      current: async () => url,
      ownsCurrent: async () => true,
      spawn: () => assert.fail("duplicate process"),
      launch: async () => launched++,
    },
  );
  assert.deepEqual(result, { status: "READY", reused: true });
  assert.equal(launched, 1);
});
test("missing or symbolic standalone launcher prevents startup", async (t) => {
  const { root, command } = await fixture(t);
  await fs.unlink(join(root, "LoDAMSetup"));
  await assert.rejects(
    startLocalSetup(command, { home: root }, { current: async () => null }),
    { code: "LAUNCHER_MISSING" },
  );
  await fs.symlink(join(root, "unused"), join(root, "LoDAMSetup"));
  await assert.rejects(
    startLocalSetup(command, { home: root }, { current: async () => null }),
    { code: "LAUNCHER_MISSING" },
  );
});
test("start failure and early exit have distinct fixed diagnostics", async (t) => {
  const { root, command } = await fixture(t);
  await assert.rejects(
    startLocalSetup(
      command,
      { home: root },
      { current: async () => null, spawn: () => child("error") },
    ),
    { code: "LAUNCHER_FAILED" },
  );
  await assert.rejects(
    startLocalSetup(
      command,
      { home: root },
      { current: async () => null, spawn: () => child("spawn", 0) },
    ),
    { code: "LAUNCHER_EXITED" },
  );
});
test("unready new controller is stopped after a bounded startup wait", async (t) => {
  const { root, command } = await fixture(t);
  let proc;
  await assert.rejects(
    startLocalSetup(
      command,
      { home: root, timeout: 0 },
      { current: async () => null, spawn: () => (proc = child()) },
    ),
    { code: "SESSION_NOT_READY" },
  );
  assert.equal(proc.killed, true);
});
test("failed browser launch stops only a newly started controller", async (t) => {
  const { root, command } = await fixture(t);
  let proc,
    calls = 0;
  await assert.rejects(
    startLocalSetup(
      command,
      { home: root },
      {
        current: async () => (++calls === 1 ? null : url),
        spawn: () => (proc = child()),
        launch: async () => {
          throw Error("private marker");
        },
      },
    ),
    { code: "BROWSER_NOT_OPENED" },
  );
  assert.equal(proc.killed, true);
  await assert.rejects(
    startLocalSetup(
      command,
      { home: root },
      {
        current: async () => url,
        ownsCurrent: async () => true,
        spawn: () => assert.fail("must not own reused process"),
        launch: async () => {
          throw Error();
        },
      },
    ),
    { code: "BROWSER_NOT_OPENED" },
  );
});

test("default readiness probe authenticates the real owner endpoint", async (t) => {
  const { createServer } = await import("node:http");
  const { root, command } = await fixture(t);
  const token = "a".repeat(43);
  const server = createServer((req, res) => {
    assert.equal(req.headers.authorization, "Bearer " + token);
    res.writeHead(200).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await fs.mkdir(join(root, ".lodam"), { mode: 0o700 });
  await fs.writeFile(
    join(root, ".lodam/setup-channel.json"),
    JSON.stringify({
      url: "http://127.0.0.1:" + server.address().port + "/#session=" + token,
    }),
    { mode: 0o600 },
  );
  assert.deepEqual(
    await startLocalSetup(
      command,
      { home: root },
      { launch: async () => {}, ownsCurrent: async () => true },
    ),
    { status: "READY", reused: true },
  );
});
test("missing default channel and unexpected startup failures remain safe", async (t) => {
  const { root, command } = await fixture(t);
  await assert.rejects(
    startLocalSetup(
      command,
      { home: root },
      { spawn: () => child("spawn", 0) },
    ),
    { code: "LAUNCHER_EXITED" },
  );
  await assert.rejects(
    startLocalSetup(
      command,
      { home: root },
      {
        current: async () => {
          throw Error("private marker");
        },
      },
    ),
    { code: "STARTUP_FAILED" },
  );
});

test("an older active controller is preserved instead of silently changing its host", async (t) => {
  const { root, command } = await fixture(t);
  await assert.rejects(
    startLocalSetup(
      command,
      { home: root },
      {
        current: async () => url,
        spawn: () => assert.fail("must preserve active work"),
        launch: async () => assert.fail("must not register a new session"),
      },
    ),
    { code: "EXISTING_SESSION_ACTIVE" },
  );
});
test("a recorded standalone owner can be reused without duplicating a process", async (t) => {
  const { root, command } = await fixture(t);
  let checks = 0;
  await startLocalSetup(
    command,
    { home: root },
    {
      current: async () => (++checks === 1 ? null : url),
      spawn: () => child(),
      launch: async () => {},
    },
  );
  assert.deepEqual(
    await startLocalSetup(
      command,
      { home: root },
      {
        current: async () => url,
        spawn: () => assert.fail("duplicate process"),
        launch: async () => {},
      },
    ),
    { status: "READY", reused: true },
  );
  await fs.writeFile(join(root, ".lodam/bootstrap-owner.json"), "invalid", {
    mode: 0o600,
  });
  await assert.rejects(
    startLocalSetup(
      command,
      { home: root },
      { current: async () => url, launch: async () => {} },
    ),
    { code: "EXISTING_SESSION_ACTIVE" },
  );
});
