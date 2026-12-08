# LoDAM Setup

Install the local setup MCP for the proprietary LoDAM DAM. Customers receive compiled native software; the application source stays private.

## Install with Claude Code

Use a normal terminal with **Node.js 24 or newer**, npm and your Claude Code CLI installed. Claude uses its own sign-in/subscription; LoDAM does not request a model API key.

```sh
npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/heads/main.tar.gz install --client claude
```

This downloads the platform package, verifies its pinned size/SHA-256, extracts the bundled runtime and registers `lodam-setup` in Claude's user configuration. No repository clone, GitHub sign-in, Java, Docker, PostgreSQL or Keycloak installation is required. The public bootstrap code is small; it does not contain the DAM source.

Start a **new Claude session**, run `/mcp` and check `lodam-setup`. The MCP starts the local installer and opens its private browser screen when desktop browsing is available. Tell Claude:

> Use lodam-setup to install LoDAM. Guide me through the local choices. After I approve the installation plan in the browser, complete installation, verify it and hand over. Stop when I need to sign in or complete MFA.

Enter passwords, owner details and recovery material only in the local browser. After verified handover, remove the temporary connection:

```sh
claude mcp remove --scope user lodam-setup
```

Then use the installed LoDAM application shortcut. Day-to-day DAM assistance has independent user/group permissions; setup does not grant permanent administrator access.

## Codex and other compatible clients

For Codex, use the same installer with `--client codex`:

```sh
npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/heads/main.tar.gz install --client codex
```

For clients with their own configuration interface, `--client none` installs the native program and prints local stdio JSON. Keep that JSON in client settings rather than model chat. A client must be able to launch a local MCP program. A cloud-only website without that capability cannot execute it directly.

## Computers and prerequisites

Windows x64, macOS Intel/Apple Silicon and Linux x64 packages are supplied. Windows extraction uses PowerShell, macOS uses the built-in `ditto`, and Linux needs `unzip`. Allow approximately 3 GiB free disk before bootstrap extraction, plus asset/backup space. The native installer checks at least 4 GiB RAM and 2 GiB remaining disk before provisioning. All services are local by default.

An existing client entry is not silently replaced. If registration reports a conflict, inspect/remove the old `lodam-setup` entry through that client and rerun. Verified packages are reused after registration failures. Interrupted downloads are discarded; consumed setup binaries are not reused.

For a computer without Node/npm, download the matching compiled ZIP from [Releases](https://github.com/NeuraCodeSys/lodam-setup/releases), extract the whole package and open its native setup application. Node is a prerequisite of the npm bootstrap route, not of the installed DAM.

## Testing release status

The first public release is being prepared. Do not treat the command as available until `testing-ffe5eb09f27b` is published with all four native ZIPs and checksums.

These are **unsigned testing builds**, not publisher-signed production releases. SHA-256 checks provide pinned package integrity; they are not publisher signing or notarization. Windows/macOS execution and actual consumer-client acceptance require their own recorded evidence. Respect operating-system and organization software policies.

## Local development and publication

Run `npm test` and `npm run test:coverage` locally with Node 24+. Tests cover failed checksums/sizes, download origins, platform selection, argument handling, cache recovery and registration boundaries using synthetic fixtures. Protocol and native Linux installation evidence for the compiled application is recorded with its release.

The manual publication workflow only promotes existing, locally verified compiled packages. It checks pinned sizes/checksums before exposing a draft release. It runs no tests, scans or source builds. Its temporary artifact URLs are a publisher transfer mechanism and are not used by customer installations. Never supply production credentials or customer data as workflow inputs. Future publication should use the publisher's approved artifact source and signing process.

This repository is proprietary. Public visibility grants no open-source license. Preserve the third-party notices shipped in compiled packages.
