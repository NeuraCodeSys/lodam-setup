import * as fs from "node:fs/promises";
import { constants } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import {
  readBrowserSession,
  checkBrowserSession,
  launchBrowser,
} from "./browser.mjs";
export class StartupError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
export function setupLauncher(command) {
  const name = basename(command);
  if (name !== "LoDAMSetupMCP" && name !== "LoDAMSetupMCP.exe")
    throw new StartupError("INVALID_LAUNCHER");
  return join(
    dirname(command),
    name.endsWith(".exe") ? "LoDAMSetup.exe" : "LoDAMSetup",
  );
}
export function setupProfile(home = homedir()) {
  if (!home || /["\r\n]/.test(home))
    throw new StartupError("UNSUPPORTED_PROFILE");
  return {
    home,
    profile: join(home, ".lodam"),
    args: ["--native-mcp-stdio=" + join(home, ".lodam", "setup-channel.json")],
  };
}
const ownerFile = "bootstrap-owner.json";
const fingerprint = (url) =>
  createHash("sha256").update(url.href).digest("hex");
async function managedOwner(profile, url) {
  let file;
  try {
    file = await fs.open(
      join(profile, ownerFile),
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    const stat = await file.stat();
    if (
      !stat.isFile() ||
      stat.size > 2048 ||
      (process.getuid &&
        (stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0))
    )
      return false;
    const record = JSON.parse(await file.readFile("utf8"));
    if (
      record.version !== 1 ||
      !Number.isSafeInteger(record.pid) ||
      record.pid < 1 ||
      record.fingerprint !== fingerprint(url)
    )
      return false;
    process.kill(record.pid, 0);
    return true;
  } catch {
    return false;
  } finally {
    await file?.close();
  }
}
async function recordOwner(profile, url, pid) {
  await fs.mkdir(profile, { recursive: true, mode: 0o700 });
  const file = join(profile, ownerFile),
    temporary = join(profile, ".owner-" + randomUUID());
  try {
    await fs.writeFile(
      temporary,
      JSON.stringify({ version: 1, pid, fingerprint: fingerprint(url) }),
      { flag: "wx", mode: 0o600 },
    );
    await fs.rename(temporary, file);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}
export async function startLocalSetup(
  command,
  { home = homedir(), timeout = 15000 } = {},
  ports = {},
) {
  const settings = setupProfile(home);
  const current =
    ports.current ??
    (async () => {
      try {
        const url = await readBrowserSession(settings.profile);
        await checkBrowserSession(url);
        return url;
      } catch {
        return null;
      }
    });
  const launch = ports.launch ?? launchBrowser;
  let child;
  try {
    let url = await current();
    const reused = !!url;
    if (
      url &&
      !(await (ports.ownsCurrent ?? managedOwner)(settings.profile, url))
    )
      throw new StartupError("EXISTING_SESSION_ACTIVE");
    if (!url) {
      const launcher = setupLauncher(command);
      let stat;
      try {
        stat = await fs.lstat(launcher);
      } catch {
        throw new StartupError("LAUNCHER_MISSING");
      }
      if (!stat.isFile() || stat.isSymbolicLink())
        throw new StartupError("LAUNCHER_MISSING");
      const normalized = settings.home.replaceAll("\\", "/");
      child = (ports.spawn ?? spawn)(launcher, [], {
        detached: true,
        windowsHide: true,
        stdio: "ignore",
        env: {
          ...process.env,
          JAVA_TOOL_OPTIONS:
            '-Djava.awt.headless=true -Duser.home="' + normalized + '"',
          JDK_JAVA_OPTIONS: "",
          _JAVA_OPTIONS: "",
        },
      });
      await new Promise((resolve, reject) => {
        child.once("spawn", resolve);
        child.once("error", () => reject(new StartupError("LAUNCHER_FAILED")));
      });
      const deadline = Date.now() + timeout;
      while (!(url = await current())) {
        if (child.exitCode !== null || child.signalCode)
          throw new StartupError("LAUNCHER_EXITED");
        if (Date.now() >= deadline) throw new StartupError("SESSION_NOT_READY");
        await delay(100);
      }
    }
    if (child) await recordOwner(settings.profile, url, child.pid);
    try {
      await launch(url);
    } catch {
      throw new StartupError("BROWSER_NOT_OPENED");
    }
    child?.unref();
    return { status: "READY", reused };
  } catch (error) {
    if (child && child.exitCode === null && !child.signalCode)
      child.kill("SIGTERM");
    throw error instanceof StartupError
      ? error
      : new StartupError("STARTUP_FAILED");
  }
}
