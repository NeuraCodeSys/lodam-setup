import * as fs from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
const targets = ["linux-x64", "windows-x64", "macos-x64", "macos-arm64"];
const hosts = new Set([
  "github.com",
  "release-assets.githubusercontent.com",
  "objects.githubusercontent.com",
  "github-releases.githubusercontent.com",
]);
const base = "https://github.com/NeuraCodeSys/lodam-setup/releases/download/";
export class SetupError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
function requireThat(condition, code) {
  if (!condition) throw new SetupError(code);
}
function keys(value, expected) {
  return (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).sort().join(",") === [...expected].sort().join(",")
  );
}
export function platformTarget(
  platform = process.platform,
  arch = process.arch,
) {
  const target =
    { linux: "linux", win32: "windows", darwin: "macos" }[platform] +
    "-" +
    arch;
  requireThat(targets.includes(target), "UNSUPPORTED_PLATFORM");
  return target;
}
export function validateRelease(release) {
  requireThat(
    keys(release, [
      "schemaVersion",
      "releaseTag",
      "sourceCommit",
      "testing",
      "assets",
    ]),
    "INVALID_RELEASE",
  );
  requireThat(
    release.schemaVersion === 1 &&
      release.testing === true &&
      typeof release.sourceCommit === "string" &&
      /^[a-f0-9]{40}$/.test(release.sourceCommit),
    "INVALID_RELEASE",
  );
  requireThat(
    release.releaseTag === "testing-" + release.sourceCommit.slice(0, 12) &&
      keys(release.assets, targets),
    "INVALID_RELEASE",
  );
  for (const target of targets) {
    const asset = release.assets[target];
    requireThat(
      keys(asset, ["filename", "sha256", "bytes"]),
      "INVALID_RELEASE",
    );
    requireThat(
      asset.filename ===
        "LoDAMSetup-" +
          target +
          "-" +
          release.sourceCommit.slice(0, 12) +
          ".zip" &&
        typeof asset.sha256 === "string" &&
        /^[a-f0-9]{64}$/.test(asset.sha256) &&
        Number.isSafeInteger(asset.bytes) &&
        asset.bytes > 0 &&
        asset.bytes <= 512 * 1024 * 1024,
      "INVALID_RELEASE",
    );
  }
  return release;
}
export function nativeRelative(target) {
  requireThat(targets.includes(target), "UNSUPPORTED_PLATFORM");
  return target.startsWith("windows")
    ? "LoDAMSetup/LoDAMSetupMCP.exe"
    : target.startsWith("macos")
      ? "LoDAMSetup.app/Contents/MacOS/LoDAMSetupMCP"
      : "LoDAMSetup/bin/LoDAMSetupMCP";
}
function approvedUrl(value) {
  const url = new URL(value);
  requireThat(
    url.protocol === "https:" &&
      hosts.has(url.hostname) &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === "443"),
    "DOWNLOAD_ORIGIN_REJECTED",
  );
  return url;
}
export async function downloadArtifact(
  url,
  destination,
  asset,
  fetcher = fetch,
) {
  let response;
  let created = false;
  const signal = AbortSignal.timeout(10 * 60 * 1000);
  try {
    for (let hop = 0; hop < 6; hop++) {
      approvedUrl(url);
      response = await fetcher(url, { redirect: "manual", signal });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        requireThat(location && hop < 5, "DOWNLOAD_FAILED");
        url = new URL(location, url).href;
        continue;
      }
      break;
    }
    requireThat(response?.status === 200 && response.body, "DOWNLOAD_FAILED");
    const length = response.headers.get("content-length");
    requireThat(!length || Number(length) === asset.bytes, "SIZE_MISMATCH");
    const hash = createHash("sha256");
    let received = 0;
    const output = createWriteStream(destination, { flags: "wx", mode: 0o600 });
    output.once("open", () => {
      created = true;
    });
    await pipeline(
      Readable.fromWeb(response.body),
      new Transform({
        transform(chunk, encoding, callback) {
          received += chunk.length;
          if (received > asset.bytes)
            return callback(new SetupError("SIZE_MISMATCH"));
          hash.update(chunk);
          callback(null, chunk);
        },
      }),
      output,
      { signal },
    );
    requireThat(received === asset.bytes, "SIZE_MISMATCH");
    requireThat(hash.digest("hex") === asset.sha256, "CHECKSUM_MISMATCH");
  } catch (error) {
    if (created) await fs.rm(destination, { force: true }).catch(() => {});
    throw error instanceof SetupError
      ? error
      : new SetupError("DOWNLOAD_FAILED");
  }
}
export async function runClient(
  client,
  args,
  platform = process.platform,
  runner = exec,
) {
  requireThat(["claude", "codex"].includes(client), "INVALID_CLIENT");
  if (platform === "win32") {
    await runner(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$ErrorActionPreference='Stop'; $clientArgs=@(ConvertFrom-Json -InputObject $env:LODAM_CLIENT_ARGS); & $env:LODAM_CLIENT @clientArgs; if ($LASTEXITCODE) { exit $LASTEXITCODE }",
      ],
      {
        env: {
          ...process.env,
          LODAM_CLIENT: client,
          LODAM_CLIENT_ARGS: JSON.stringify(args),
        },
        maxBuffer: 1024 * 1024,
      },
    );
  } else await runner(client, args, { maxBuffer: 1024 * 1024 });
}
export function registrationArgs(client, command, serverArgs = []) {
  requireThat(["claude", "codex"].includes(client), "INVALID_CLIENT");
  return client === "claude"
    ? [
        "mcp",
        "add",
        "--transport",
        "stdio",
        "--scope",
        "user",
        "lodam-setup",
        "--",
        command,
        ...serverArgs,
      ]
    : ["mcp", "add", "lodam-setup", "--", command, ...serverArgs];
}
export async function extractArchive(
  archive,
  destination,
  platform = process.platform,
  runner = exec,
) {
  if (platform === "win32") {
    await runner(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$ErrorActionPreference='Stop'; Expand-Archive -LiteralPath $env:LODAM_ARCHIVE -DestinationPath $env:LODAM_EXTRACT",
      ],
      {
        env: {
          ...process.env,
          LODAM_ARCHIVE: archive,
          LODAM_EXTRACT: destination,
        },
        maxBuffer: 1024 * 1024,
      },
    );
  } else if (platform === "darwin")
    await runner("/usr/bin/ditto", ["-x", "-k", archive, destination], {
      maxBuffer: 1024 * 1024,
    });
  else
    await runner("unzip", ["-q", archive, "-d", destination], {
      maxBuffer: 1024 * 1024,
    });
}
async function plainDirectory(path) {
  const stat = await fs.lstat(path);
  requireThat(
    stat.isDirectory() &&
      !stat.isSymbolicLink() &&
      (!process.getuid ||
        (stat.uid === process.getuid() && (stat.mode & 0o077) === 0)),
    "UNSAFE_INSTALL_DIRECTORY",
  );
}
async function usableCommand(directory, target) {
  try {
    await plainDirectory(directory);
    const command = join(directory, nativeRelative(target));
    const stat = await fs.lstat(command);
    requireThat(
      stat.isFile() &&
        !stat.isSymbolicLink() &&
        (target.startsWith("windows") || (stat.mode & 0o111) !== 0),
      "INVALID_NATIVE_PACKAGE",
    );
    return command;
  } catch {
    return null;
  }
}
export async function install(
  {
    release,
    client,
    target = platformTarget(),
    root = join(homedir(), ".lodam", "setup-distribution"),
  },
  ports = {},
) {
  validateRelease(release);
  requireThat(targets.includes(target), "UNSUPPORTED_PLATFORM");
  requireThat(["claude", "codex", "none"].includes(client), "INVALID_CLIENT");
  const run = ports.runClient ?? runClient;
  if (client !== "none") {
    try {
      await run(client, ["--version"]);
    } catch {
      throw new SetupError("CLIENT_NOT_FOUND");
    }
  }
  await fs.mkdir(dirname(root), { recursive: true, mode: 0o700 });
  await plainDirectory(dirname(root));
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  await plainDirectory(root);
  const asset = release.assets[target];
  let command;
  let reused = false;
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith("setup-" + target + "-"))
      continue;
    const directory = join(root, entry.name);
    try {
      const receiptFile = join(directory, ".lodam-bootstrap.json");
      const receiptStat = await fs.lstat(receiptFile);
      if (
        !receiptStat.isFile() ||
        receiptStat.isSymbolicLink() ||
        receiptStat.size > 4096
      )
        continue;
      const receipt = JSON.parse(await fs.readFile(receiptFile, "utf8"));
      if (
        receipt.sha256 === asset.sha256 &&
        receipt.sourceCommit === release.sourceCommit &&
        receipt.target === target
      ) {
        command = await usableCommand(directory, target);
        if (command) {
          reused = true;
          break;
        }
      }
    } catch {
      /* An interrupted/consumed installation is not reusable. */
    }
  }
  if (!command) {
    const stage = await fs.mkdtemp(join(root, "download-"));
    try {
      const archive = join(stage, "package.zip");
      await (ports.download ?? downloadArtifact)(
        base + release.releaseTag + "/" + asset.filename,
        archive,
        asset,
      );
      const extracted = join(stage, "content");
      await fs.mkdir(extracted, { mode: 0o700 });
      try {
        await (ports.extract ?? extractArchive)(archive, extracted);
      } catch {
        throw new SetupError("EXTRACTION_FAILED");
      }
      requireThat(
        await usableCommand(extracted, target),
        "INVALID_NATIVE_PACKAGE",
      );
      await fs.writeFile(
        join(extracted, ".lodam-bootstrap.json"),
        JSON.stringify({
          sha256: asset.sha256,
          sourceCommit: release.sourceCommit,
          target,
        }),
        { mode: 0o600, flag: "wx" },
      );
      const directory = join(root, "setup-" + target + "-" + randomUUID());
      await fs.rename(extracted, directory);
      command = join(directory, nativeRelative(target));
    } finally {
      await fs.rm(stage, { recursive: true, force: true });
    }
  }
  if (ports.beforeRegister) await ports.beforeRegister(command);
  const serverArgs = ports.serverArgs ?? [];
  if (client !== "none") {
    try {
      await run(client, registrationArgs(client, command, serverArgs));
    } catch {
      throw new SetupError("CLIENT_REGISTRATION_FAILED");
    }
  }
  return {
    command,
    args: serverArgs,
    client,
    target,
    reused,
    sourceCommit: release.sourceCommit,
  };
}
