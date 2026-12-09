import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import {
  browserAddress,
  updateBrowserAddress,
  readBrowserSession,
  checkBrowserSession,
  launchBrowser,
  openSetup,
} from "../lib/browser.mjs";
const token = "a".repeat(43);

test("update links retain their validated URL type without mutating the session address", async () => {
  const original = new URL("http://127.0.0.1:23456/#session=" + token);
  for (const input of [original, original.href]) {
    const updated = updateBrowserAddress(input);
    assert.ok(updated instanceof URL);
    assert.equal(updated.href, original.href + "&intent=update");
    const calls = [];
    await launchBrowser(updated, "linux", async (...args) => calls.push(args));
    assert.deepEqual(calls[0].slice(0, 2), ["xdg-open", [updated.href]]);
  }
  assert.equal(original.hash, "#session=" + token);
  for (const invalid of [
    null,
    {},
    "https://remote.invalid/#session=" + token,
    "http://127.0.0.1:23456/?forward=1#session=" + token,
    original.href + "&unapproved=1",
  ])
    assert.throws(() => updateBrowserAddress(invalid));
});
async function profile(t) {
  const root = await fs.mkdtemp(join(tmpdir(), "lodam-browser-test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}
async function channel(root, url, extra = {}) {
  await fs.writeFile(
    join(root, "setup-channel.json"),
    JSON.stringify({ url, mcpToken: "private-marker", ...extra }),
    { mode: 0o600 },
  );
}
async function listener(t, handler) {
  const server = createServer(handler);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(
    () =>
      new Promise((r) => {
        server.closeAllConnections();
        server.close(r);
      }),
  );
  return {
    server,
    url: browserAddress(
      "http://127.0.0.1:" + server.address().port + "/#session=" + token,
    ),
  };
}
test("current session is verified and opened without returning private contents", async (t) => {
  const root = await profile(t);
  let hits = 0,
    opened;
  const { url } = await listener(t, (req, res) => {
    hits++;
    assert.equal(req.url, "/api/status");
    assert.equal(req.headers.authorization, "Bearer " + token);
    res.writeHead(200).end('{"private":"not returned"}');
  });
  await channel(root, url.href);
  const result = await openSetup(
    { profile: root },
    {
      launch: async (value) => {
        opened = value.href;
      },
    },
  );
  assert.equal(opened, url.href);
  assert.equal(hits, 1);
  assert.deepEqual(result, { status: "OPENED" });
  assert.equal(JSON.stringify(result).includes(token), false);
});
test("only a bounded loopback browser URL with a valid fragment is accepted", () => {
  for (const value of [
    null,
    {},
    "not a URL",
    "https://127.0.0.1:4444/#session=" + token,
    "http://example.com:4444/#session=" + token,
    "http://127.0.0.1:80/#session=" + token,
    "http://127.0.0.1:4444/other#session=" + token,
    "http://127.0.0.1:4444/?query=value#session=" + token,
    "http://user@127.0.0.1:4444/#session=" + token,
    "http://127.0.0.1:4444/#session=short",
  ])
    assert.throws(() => browserAddress(value), { code: "INVALID_SESSION" });
});
test("missing, corrupt and oversized session files do not open a browser", async (t) => {
  const root = await profile(t),
    file = join(root, "setup-channel.json");
  await assert.rejects(readBrowserSession(root), {
    code: "SESSION_UNAVAILABLE",
  });
  for (const data of [
    "broken",
    "x".repeat(8193),
    JSON.stringify({ url: "http://evil.example/#session=" + token }),
  ]) {
    await fs.writeFile(file, data, { mode: 0o600 });
    await assert.rejects(readBrowserSession(root));
  }
});
test("non-private files and symbolic links are rejected", async (t) => {
  const root = await profile(t),
    file = join(root, "setup-channel.json");
  await channel(root, "http://127.0.0.1:4444/#session=" + token);
  await fs.chmod(file, 0o644);
  await assert.rejects(readBrowserSession(root), {
    code: "SESSION_UNAVAILABLE",
  });
  await fs.unlink(file);
  await fs.writeFile(join(root, "target"), "private", { mode: 0o600 });
  await fs.symlink(join(root, "target"), file);
  await assert.rejects(readBrowserSession(root), {
    code: "SESSION_UNAVAILABLE",
  });
  await fs.unlink(file);
  await fs.mkdir(file);
  await assert.rejects(readBrowserSession(root), {
    code: "SESSION_UNAVAILABLE",
  });
  const link = join(root, "profile-link");
  await fs.symlink(root, link);
  await assert.rejects(readBrowserSession(link), {
    code: "SESSION_UNAVAILABLE",
  });
  await fs.chmod(root, 0o777);
  await assert.rejects(readBrowserSession(root), {
    code: "SESSION_UNAVAILABLE",
  });
});
test("stale port and revoked authorization fail before opening", async (t) => {
  const root = await profile(t);
  let launches = 0;
  const { url, server } = await listener(t, (req, res) =>
    res.writeHead(401).end(),
  );
  await channel(root, url.href);
  await assert.rejects(
    openSetup({ profile: root }, { launch: async () => launches++ }),
    { code: "SESSION_UNAVAILABLE" },
  );
  await new Promise((r) => server.close(r));
  await assert.rejects(
    openSetup({ profile: root }, { launch: async () => launches++ }),
    { code: "SESSION_UNAVAILABLE" },
  );
  assert.equal(launches, 0);
});
test("HTTP redirects never send the browser credential to a second endpoint", async (t) => {
  let otherHits = 0;
  const other = await listener(t, (req, res) => {
    otherHits++;
    res.end();
  });
  const first = await listener(t, (req, res) =>
    res.writeHead(302, { Location: other.url.href }).end(),
  );
  await assert.rejects(checkBrowserSession(first.url), {
    code: "SESSION_UNAVAILABLE",
  });
  assert.equal(otherHits, 0);
});
test("unresponsive listener has a bounded timeout", async (t) => {
  const { url } = await listener(t, () => {});
  await assert.rejects(checkBrowserSession(url, 30), {
    code: "SESSION_UNAVAILABLE",
  });
});
test("browser launch failure returns a safe fixed reason", async (t) => {
  const root = await profile(t),
    { url } = await listener(t, (req, res) => res.writeHead(200).end());
  await channel(root, url.href);
  await assert.rejects(
    openSetup(
      { profile: root },
      {
        launch: async () => {
          throw Error("private credential marker");
        },
      },
    ),
    { code: "BROWSER_UNAVAILABLE" },
  );
});
test("OS browser commands use structured arguments and never interpolate the capability", async () => {
  const url = browserAddress("http://127.0.0.1:4444/#session=" + token),
    calls = [];
  const run = async (...args) => calls.push(args);
  for (const os of ["linux", "darwin", "win32"])
    await launchBrowser(url, os, run);
  assert.deepEqual(calls[0].slice(0, 2), ["xdg-open", [url.href]]);
  assert.equal(calls[1][0], "/usr/bin/open");
  assert.equal(calls[2][0], "powershell.exe");
  assert.equal(calls[2][1].at(-1).includes(token), false);
  assert.equal(calls[2][2].env.LODAM_LOCAL_SETUP_URL, url.href);
  await assert.rejects(launchBrowser(url, "unsupported", run), {
    code: "BROWSER_UNAVAILABLE",
  });
});
