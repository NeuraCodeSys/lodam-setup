#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { install, SetupError } from "../lib/install.mjs";

if (Number(process.versions.node.split(".")[0]) < 24) {
  console.error("LoDAM setup requires Node.js 24 or newer.");
  process.exit(1);
}
const args = process.argv.slice(2);
if (args.length === 1 && args[0] === "--version") {
  console.log("0.1.0");
  process.exit(0);
}
if (args.length === 0 || args[0] === "--help") {
  console.log("Usage: lodam-setup install --client claude|codex|none");
  process.exit(0);
}
if (
  args.length !== 3 ||
  args[0] !== "install" ||
  args[1] !== "--client" ||
  !["claude", "codex", "none"].includes(args[2])
) {
  console.error("Usage: lodam-setup install --client claude|codex|none");
  process.exit(1);
}
const messages = {
  UNSUPPORTED_PLATFORM:
    "Supported: Windows x64, macOS Intel/Apple Silicon and Linux x64.",
  CLIENT_NOT_FOUND:
    "The selected client CLI is unavailable. Install it and sign in, then retry.",
  CLIENT_REGISTRATION_FAILED:
    "Client registration failed. The verified package is retained for retry. Inspect an existing lodam-setup client entry before replacing it.",
  CHECKSUM_MISMATCH:
    "Package checksum verification failed. Nothing was registered.",
  SIZE_MISMATCH: "Package size verification failed. Nothing was registered.",
  DOWNLOAD_FAILED: "Package download failed. Check connectivity and retry.",
  DOWNLOAD_ORIGIN_REJECTED: "An unexpected download destination was rejected.",
  EXTRACTION_FAILED:
    "Package extraction failed. Windows needs PowerShell; Linux needs unzip; macOS uses the built-in ditto utility.",
  INVALID_NATIVE_PACKAGE: "The package has no usable native MCP executable.",
  INVALID_RELEASE: "Release metadata is invalid. No package was installed.",
  UNSAFE_INSTALL_DIRECTORY:
    "The setup cache must be an ordinary directory owned by your account.",
};
try {
  const release = JSON.parse(
    await readFile(new URL("../release.json", import.meta.url), "utf8"),
  );
  console.log(
    "Installing the proprietary LoDAM setup MCP — unsigned testing release.",
  );
  console.log(
    "Downloading and checking the platform package; an existing verified download may be reused.",
  );
  const result = await install({ release, client: args[2] });
  if (result.client === "none")
    console.log(
      JSON.stringify(
        {
          mcpServers: { "lodam-setup": { command: result.command, args: [] } },
        },
        null,
        2,
      ),
    );
  else {
    console.log("Registered lodam-setup with " + result.client + ".");
    console.log(
      "Start a new client session and check its MCP connection. The local browser collects private choices and approval.",
    );
  }
  console.log(
    "After verified handover, remove the temporary lodam-setup entry from your client.",
  );
} catch (error) {
  console.error(
    error instanceof SetupError
      ? (messages[error.code] ?? "Setup failed safely.")
      : "Setup could not complete. Check local disk space, ownership and installation prerequisites.",
  );
  process.exitCode = 1;
}
