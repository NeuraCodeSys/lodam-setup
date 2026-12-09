import * as fs from "node:fs/promises";
import { constants } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Agent, request } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
export class BrowserError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
function privateOwner(stat) {
  return (
    !process.getuid ||
    (stat.uid === process.getuid() && (stat.mode & 0o077) === 0)
  );
}
export function browserAddress(value) {
  try {
    const url = new URL(value);
    if (
      typeof value !== "string" ||
      url.protocol !== "http:" ||
      url.hostname !== "127.0.0.1" ||
      url.pathname !== "/" ||
      url.search ||
      url.username ||
      url.password ||
      Number(url.port) < 1024 ||
      !/^#session=[A-Za-z0-9_-]{43}$/.test(url.hash)
    )
      throw Error();
    return url;
  } catch {
    throw new BrowserError("INVALID_SESSION");
  }
}

export function updateBrowserAddress(value) {
  const url = browserAddress(value instanceof URL ? value.href : value);
  url.hash += "&intent=update";
  return url;
}
export async function readBrowserSession(profile) {
  let file;
  try {
    const directory = await fs.lstat(profile);
    if (
      !directory.isDirectory() ||
      directory.isSymbolicLink() ||
      !privateOwner(directory)
    )
      throw Error();
    file = await fs.open(
      join(profile, "setup-channel.json"),
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    const stat = await file.stat();
    if (!stat.isFile() || !privateOwner(stat) || stat.size > 8192)
      throw Error();
    const buffer = Buffer.alloc(8193);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead > 8192) throw Error();
    const channel = JSON.parse(buffer.subarray(0, bytesRead).toString("utf8"));
    return browserAddress(channel.url);
  } catch (error) {
    throw error instanceof BrowserError
      ? error
      : new BrowserError("SESSION_UNAVAILABLE");
  } finally {
    await file?.close();
  }
}
export async function checkBrowserSession(url, timeout = 3000) {
  // A dedicated direct agent prevents a proxy from receiving the browser capability.
  const agent = new Agent({ keepAlive: false, proxyEnv: {} });
  try {
    await new Promise((resolve, reject) => {
      const call = request(
        {
          hostname: "127.0.0.1",
          port: Number(url.port),
          path: "/api/status",
          method: "GET",
          agent,
          headers: { Authorization: "Bearer " + url.hash.slice(9) },
          timeout,
        },
        (response) => {
          response.destroy();
          response.statusCode === 200
            ? resolve()
            : reject(new BrowserError("SESSION_UNAVAILABLE"));
        },
      );
      call.on("timeout", () => call.destroy());
      call.on("error", () => reject(new BrowserError("SESSION_UNAVAILABLE")));
      call.end();
    });
  } finally {
    agent.destroy();
  }
}
export async function launchBrowser(
  url,
  platform = process.platform,
  runner = exec,
) {
  if (platform === "win32")
    await runner(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Start-Process -FilePath $env:LODAM_LOCAL_SETUP_URL",
      ],
      {
        env: { ...process.env, LODAM_LOCAL_SETUP_URL: url.href },
        maxBuffer: 65536,
      },
    );
  else if (platform === "darwin")
    await runner("/usr/bin/open", [url.href], { maxBuffer: 65536 });
  else if (platform === "linux")
    await runner("xdg-open", [url.href], { maxBuffer: 65536 });
  else throw new BrowserError("BROWSER_UNAVAILABLE");
}
export async function openSetup(
  { profile = join(homedir(), ".lodam") } = {},
  ports = {},
) {
  const url = await readBrowserSession(profile);
  await checkBrowserSession(url);
  try {
    await (ports.launch ?? launchBrowser)(url);
  } catch {
    throw new BrowserError("BROWSER_UNAVAILABLE");
  }
  return { status: "OPENED" };
}
