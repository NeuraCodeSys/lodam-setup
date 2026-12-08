// Optional local integration check; no account, model request or real catalog data.
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { install, runClient, nativeRelative } from "../lib/install.mjs";
const exec = promisify(execFile);
const cli = process.env.LODAM_CLAUDE_CLI;
assert.ok(cli, "Set LODAM_CLAUDE_CLI to the supplied Claude CLI executable.");
assert.ok((await fs.stat(cli)).isFile());
const root = await fs.mkdtemp(join(tmpdir(), "lodam-claude-registration-"));
const config = join(root, "client");
await fs.mkdir(config, { mode: 0o700 });
const runner = (command, args, options) =>
  exec(command === "claude" ? cli : command, args, {
    ...options,
    env: {
      ...process.env,
      ...options.env,
      CLAUDE_CONFIG_DIR: config,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    },
  });
const run = (client, args) => runClient(client, args, process.platform, runner);
try {
  const release = JSON.parse(
    await fs.readFile(new URL("../release.json", import.meta.url)),
  );
  const payload = Buffer.from("synthetic archive fixture");
  release.assets["linux-x64"].bytes = payload.length;
  release.assets["linux-x64"].sha256 = createHash("sha256")
    .update(payload)
    .digest("hex");
  const result = await install(
    {
      release,
      client: "claude",
      target: "linux-x64",
      root: join(root, "cache"),
    },
    {
      download: async (url, path) => fs.writeFile(path, payload),
      extract: async (archive, destination) => {
        const path = join(destination, nativeRelative("linux-x64"));
        await fs.mkdir(dirname(path), { recursive: true });
        await fs.writeFile(path, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
      },
      runClient: run,
    },
  );
  let found = false;
  for (const name of await fs.readdir(config, { recursive: true })) {
    const file = join(config, name);
    if (!name.endsWith(".json") || !(await fs.stat(file)).isFile()) continue;
    try {
      const stored = JSON.parse(await fs.readFile(file, "utf8"));
      if (stored.mcpServers?.["lodam-setup"]?.command === result.command) {
        assert.deepEqual(stored.mcpServers["lodam-setup"].args, []);
        found = true;
      }
    } catch (error) {
      if (error instanceof assert.AssertionError) throw error;
    }
  }
  assert.equal(
    found,
    true,
    "The real client must persist the exact native command with no arguments.",
  );
  await run("claude", ["mcp", "remove", "--scope", "user", "lodam-setup"]);
  console.log(
    "PASS actual Claude CLI: bootstrap registration, exact command persistence and removal without a model key. Native server execution is verified separately.",
  );
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
