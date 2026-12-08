import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  platformTarget,
  nativeRelative,
  validateRelease,
  downloadArtifact,
  registrationArgs,
  runClient,
  extractArchive,
  install,
} from "../lib/install.mjs";

const targets = ["linux-x64", "windows-x64", "macos-x64", "macos-arm64"];
const bytes = Buffer.from("synthetic-package");
const digest = createHash("sha256").update(bytes).digest("hex");
function release() {
  const sourceCommit = "a".repeat(40);
  return {
    schemaVersion: 1,
    releaseTag: "testing-" + sourceCommit.slice(0, 12),
    sourceCommit,
    testing: true,
    assets: Object.fromEntries(
      targets.map((p) => [
        p,
        {
          filename:
            "LoDAMSetup-" + p + "-" + sourceCommit.slice(0, 12) + ".zip",
          sha256: digest,
          bytes: bytes.length,
        },
      ]),
    ),
  };
}
async function fixture(t) {
  const directory = await fs.mkdtemp(join(tmpdir(), "lodam-bootstrap-test-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return directory;
}
async function fakeExtract(archive, dest, target = "linux-x64") {
  assert.equal((await fs.readFile(archive)).toString(), bytes.toString());
  const native = join(dest, nativeRelative(target));
  await fs.mkdir(dirname(native), { recursive: true });
  await fs.writeFile(native, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
}
function ports(target = "linux-x64") {
  const calls = { download: 0, extract: 0, run: [] };
  return {
    calls,
    download: async (url, path, asset) => {
      calls.download++;
      await downloadArtifact(url, path, asset, async () => new Response(bytes));
    },
    extract: async (archive, dest) => {
      calls.extract++;
      await fakeExtract(archive, dest, target);
    },
    runClient: async (client, args) => {
      calls.run.push([client, args]);
    },
  };
}
test("all supported OS/CPU combinations resolve and unsupported platforms fail", () => {
  for (const [os, arch, target] of [
    ["linux", "x64", "linux-x64"],
    ["win32", "x64", "windows-x64"],
    ["darwin", "x64", "macos-x64"],
    ["darwin", "arm64", "macos-arm64"],
  ])
    assert.equal(platformTarget(os, arch), target);
  for (const [os, arch] of [
    ["linux", "arm64"],
    ["win32", "arm64"],
    ["freebsd", "x64"],
  ])
    assert.throws(() => platformTarget(os, arch), {
      code: "UNSUPPORTED_PLATFORM",
    });
  assert.equal(platformTarget(), "linux-x64");
  assert.throws(() => nativeRelative("unknown"), {
    code: "UNSUPPORTED_PLATFORM",
  });
});
test("release catalog is closed, pinned and bounded", () => {
  assert.equal(validateRelease(release()).testing, true);
  const changes = [
    (r) => (r.extra = true),
    (r) => (r.schemaVersion = 2),
    (r) => (r.testing = false),
    (r) => (r.sourceCommit = {}),
    (r) => (r.releaseTag = "latest"),
    (r) => delete r.assets["macos-x64"],
    (r) => (r.assets.extra = {}),
    (r) => (r.assets["linux-x64"].bytes = 0),
    (r) => (r.assets["linux-x64"].bytes = 2 ** 30),
    (r) => (r.assets["linux-x64"].sha256 = "z".repeat(64)),
    (r) => (r.assets["linux-x64"].filename = "../package.zip"),
    (r) => (r.assets["linux-x64"].extra = true),
  ];
  for (const change of changes) {
    const r = release();
    change(r);
    assert.throws(() => validateRelease(r), { code: "INVALID_RELEASE" });
  }
  assert.throws(() => validateRelease(null), { code: "INVALID_RELEASE" });
});
test("download verifies bytes and follows only approved HTTPS redirects", async (t) => {
  const root = await fixture(t);
  let n = 0;
  await downloadArtifact(
    "https://github.com/download",
    join(root, "asset"),
    release().assets["linux-x64"],
    async () =>
      ++n === 1
        ? new Response(null, {
            status: 302,
            headers: {
              location: "https://release-assets.githubusercontent.com/package",
            },
          })
        : new Response(bytes, {
            headers: { "content-length": String(bytes.length) },
          }),
  );
  assert.equal(n, 2);
  assert.deepEqual(await fs.readFile(join(root, "asset")), bytes);
});
for (const [name, body, asset, code] of [
  ["checksum", bytes, { sha256: "0".repeat(64) }, "CHECKSUM_MISMATCH"],
  ["overflow", Buffer.concat([bytes, bytes]), {}, "SIZE_MISMATCH"],
  ["truncated", Buffer.from("x"), {}, "SIZE_MISMATCH"],
])
  test(
    "download rejects " + name + " and removes the partial file",
    async (t) => {
      const root = await fixture(t),
        destination = join(root, "asset");
      await assert.rejects(
        downloadArtifact(
          "https://github.com/download",
          destination,
          { ...release().assets["linux-x64"], ...asset },
          async () => new Response(body),
        ),
        { code },
      );
      await assert.rejects(fs.stat(destination), { code: "ENOENT" });
    },
  );
test("wrong content length, bad status, redirects and network errors do not install", async (t) => {
  const root = await fixture(t);
  const asset = release().assets["linux-x64"];
  for (const fetcher of [
    async () => new Response(bytes, { headers: { "content-length": "1" } }),
    async () => new Response("private marker", { status: 403 }),
    async () => {
      throw Error("private credential marker");
    },
    async () => new Response(null, { status: 302 }),
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://github.com/loop" },
      }),
  ]) {
    await assert.rejects(
      downloadArtifact(
        "https://github.com/download",
        join(root, "asset"),
        asset,
        fetcher,
      ),
      (e) => !e.message.includes("private"),
    );
  }
  for (const origin of [
    "http://github.com/download",
    "https://evil.example/download",
    "https://user:password@github.com/download",
    "https://github.com:444/download",
  ])
    await assert.rejects(
      downloadArtifact(
        origin,
        join(root, "asset"),
        asset,
        async () => new Response(bytes),
      ),
      { code: "DOWNLOAD_ORIGIN_REJECTED" },
    );
  await assert.rejects(
    downloadArtifact(
      "https://github.com/download",
      join(root, "asset"),
      asset,
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://evil.example/private" },
        }),
    ),
    { code: "DOWNLOAD_ORIGIN_REJECTED" },
  );
});
test("an existing file is neither overwritten nor deleted", async (t) => {
  const root = await fixture(t),
    destination = join(root, "asset");
  await fs.writeFile(destination, "keep");
  await assert.rejects(
    downloadArtifact(
      "https://github.com/download",
      destination,
      release().assets["linux-x64"],
      async () => new Response(bytes),
    ),
    { code: "DOWNLOAD_FAILED" },
  );
  assert.equal(await fs.readFile(destination, "utf8"), "keep");
});
test("client arguments preserve paths and registration is explicitly scoped", async () => {
  const command = '/path with spaces/and "quotes"/LoDAMSetupMCP';
  assert.deepEqual(registrationArgs("claude", command), [
    "mcp",
    "add",
    "--transport",
    "stdio",
    "--scope",
    "user",
    "lodam-setup",
    "--",
    command,
  ]);
  assert.deepEqual(registrationArgs("codex", command), [
    "mcp",
    "add",
    "lodam-setup",
    "--",
    command,
  ]);
  assert.throws(() => registrationArgs("unknown", command), {
    code: "INVALID_CLIENT",
  });
  const calls = [];
  const runner = async (...args) => calls.push(args);
  await runClient(
    "claude",
    registrationArgs("claude", command),
    "linux",
    runner,
  );
  assert.equal(calls[0][0], "claude");
  assert.equal(calls[0][1].at(-1), command);
  await runClient("codex", registrationArgs("codex", command), "win32", runner);
  assert.equal(calls[1][0], "powershell.exe");
  assert.equal(calls[1][1].at(-1).includes(command), false);
  assert.equal(JSON.parse(calls[1][2].env.LODAM_CLIENT_ARGS).at(-1), command);
  await assert.rejects(runClient("arbitrary", [], "linux", runner), {
    code: "INVALID_CLIENT",
  });
});
test("archive tools receive path data without interpolated shell code", async () => {
  const calls = [];
  const runner = async (...args) => calls.push(args);
  for (const os of ["linux", "darwin", "win32"])
    await extractArchive(
      "/tmp/archive with spaces.zip",
      "/tmp/target & quotes",
      os,
      runner,
    );
  assert.deepEqual(calls[0].slice(0, 2), [
    "unzip",
    ["-q", "/tmp/archive with spaces.zip", "-d", "/tmp/target & quotes"],
  ]);
  assert.equal(calls[1][0], "/usr/bin/ditto");
  assert.equal(calls[2][0], "powershell.exe");
  assert.equal(calls[2][1].at(-1).includes("/tmp/"), false);
  assert.equal(calls[2][2].env.LODAM_EXTRACT, "/tmp/target & quotes");
});
for (const target of targets)
  test(
    "complete " +
      target +
      " install registers only the extracted native launcher",
    async (t) => {
      const root = join(await fixture(t), "cache"),
        p = ports(target);
      const result = await install(
        { release: release(), client: "claude", target, root },
        p,
      );
      assert.equal(result.reused, false);
      assert.equal(p.calls.download, 1);
      assert.equal(p.calls.extract, 1);
      assert.equal(p.calls.run[0][1][0], "--version");
      assert.equal(p.calls.run[1][1].at(-1), result.command);
      assert.ok(result.command.endsWith(nativeRelative(target)));
      assert.ok((await fs.stat(result.command)).isFile());
      assert.equal(
        (await fs.readdir(root)).some((n) => n.startsWith("download-")),
        false,
      );
    },
  );
test("verified package is reused after registration failure and no successful download repeats", async (t) => {
  const root = join(await fixture(t), "cache"),
    p = ports();
  p.runClient = async (client, args) => {
    if (args[0] === "mcp") throw Error("private upstream body");
  };
  await assert.rejects(
    install(
      { release: release(), client: "claude", target: "linux-x64", root },
      p,
    ),
    { code: "CLIENT_REGISTRATION_FAILED" },
  );
  p.runClient = async () => {};
  const result = await install(
    { release: release(), client: "codex", target: "linux-x64", root },
    p,
  );
  assert.equal(result.reused, true);
  assert.equal(p.calls.download, 1);
});
test("consumed or corrupted cache entries are skipped without deleting unrelated files", async (t) => {
  const root = join(await fixture(t), "cache"),
    p = ports();
  const first = await install(
    { release: release(), client: "none", target: "linux-x64", root },
    p,
  );
  await fs.unlink(first.command);
  const sentinel = join(root, "unrelated");
  await fs.writeFile(sentinel, "keep");
  await fs.mkdir(join(root, "setup-linux-x64-interrupted"));
  await fs.writeFile(
    join(root, "setup-linux-x64-interrupted", ".lodam-bootstrap.json"),
    "broken",
  );
  const next = await install(
    { release: release(), client: "none", target: "linux-x64", root },
    p,
  );
  assert.notEqual(next.command, first.command);
  assert.equal(p.calls.download, 2);
  assert.equal(await fs.readFile(sentinel, "utf8"), "keep");
  assert.equal(p.calls.run.length, 0);
});
test("missing client fails before any filesystem or network work", async (t) => {
  const root = join(await fixture(t), "missing"),
    p = ports();
  p.runClient = async () => {
    throw Error("not found");
  };
  await assert.rejects(
    install(
      { release: release(), client: "claude", target: "linux-x64", root },
      p,
    ),
    { code: "CLIENT_NOT_FOUND" },
  );
  assert.equal(p.calls.download, 0);
  await assert.rejects(fs.stat(root), { code: "ENOENT" });
});
test("checksum failure prevents extraction and registration", async (t) => {
  const root = join(await fixture(t), "cache"),
    p = ports(),
    r = release();
  r.assets["linux-x64"].sha256 = "0".repeat(64);
  await assert.rejects(
    install({ release: r, client: "claude", target: "linux-x64", root }, p),
    { code: "CHECKSUM_MISMATCH" },
  );
  assert.equal(p.calls.extract, 0);
  assert.equal(p.calls.run.length, 1);
  assert.deepEqual(await fs.readdir(root), []);
});
test("failed extraction or missing native executable never registers a client", async (t) => {
  for (const extract of [
    async () => {
      throw Error("private error");
    },
    async () => {},
  ]) {
    const root = join(await fixture(t), "cache"),
      p = ports();
    p.extract = extract;
    await assert.rejects(
      install(
        { release: release(), client: "claude", target: "linux-x64", root },
        p,
      ),
    );
    assert.equal(p.calls.run.length, 1);
    assert.deepEqual(await fs.readdir(root), []);
  }
});
test("symlinked cache root is rejected before downloading", async (t) => {
  const directory = await fixture(t),
    actual = join(directory, "actual"),
    root = join(directory, "cache"),
    p = ports();
  await fs.mkdir(actual);
  await fs.symlink(actual, root);
  await assert.rejects(
    install(
      { release: release(), client: "none", target: "linux-x64", root },
      p,
    ),
    { code: "UNSAFE_INSTALL_DIRECTORY" },
  );
  assert.equal(p.calls.download, 0);
  assert.deepEqual(await fs.readdir(actual), []);
});
test("invalid install target and client fail closed", async (t) => {
  const root = join(await fixture(t), "cache");
  await assert.rejects(
    install({
      release: release(),
      client: "none",
      target: "linux-arm64",
      root,
    }),
    { code: "UNSUPPORTED_PLATFORM" },
  );
  await assert.rejects(
    install({
      release: release(),
      client: "unknown",
      target: "linux-x64",
      root,
    }),
    { code: "INVALID_CLIENT" },
  );
});
test("CLI exposes help/version and rejects malformed install arguments", () => {
  for (const arg of ["--help", "--version"])
    assert.ok(
      execFileSync(process.execPath, ["bin/lodam-setup.mjs", arg], {
        encoding: "utf8",
      }).length > 0,
    );
  for (const args of [
    ["install"],
    ["install", "--client", "unknown"],
    ["install", "--client", "none", "--extra"],
  ])
    assert.throws(() =>
      execFileSync(process.execPath, ["bin/lodam-setup.mjs", ...args], {
        stdio: "pipe",
      }),
    );
});

test("a writable-by-others cache is rejected before downloading", async (t) => {
  const parent = await fixture(t),
    root = join(parent, "cache"),
    p = ports();
  await fs.mkdir(root, { mode: 0o777 });
  await fs.chmod(root, 0o777);
  await assert.rejects(
    install(
      { release: release(), client: "none", target: "linux-x64", root },
      p,
    ),
    { code: "UNSAFE_INSTALL_DIRECTORY" },
  );
  assert.equal(p.calls.download, 0);
});

test("standalone readiness precedes client registration and failure cannot report registration success", async (t) => {
  const root = join(await fixture(t), "cache"),
    p = ports();
  let checked = false;
  p.serverArgs = ["--native-mcp-stdio=/synthetic/private-channel"];
  const original = p.runClient;
  p.runClient = async (client, args) => {
    if (args[0] === "mcp") assert.equal(checked, true);
    await original(client, args);
  };
  p.beforeRegister = async () => {
    checked = true;
  };
  const result = await install(
    { release: release(), client: "codex", target: "linux-x64", root },
    p,
  );
  assert.deepEqual(result.args, p.serverArgs);
  assert.equal(p.calls.run[1][1].at(-1), p.serverArgs[0]);
  p.calls.run = [];
  p.beforeRegister = async () => {
    throw Error("synthetic startup failed");
  };
  await assert.rejects(
    install(
      { release: release(), client: "codex", target: "linux-x64", root },
      p,
    ),
  );
  assert.equal(p.calls.run.length, 1);
});
