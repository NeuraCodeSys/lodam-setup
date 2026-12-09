# LoDAM Setup

Install the local setup MCP for the proprietary LoDAM DAM. Customers receive compiled native software; the application source stays private.

## Install with Claude Code

Use a normal terminal with **Node.js 24 or newer**, npm and your Claude Code CLI installed. Claude uses its own sign-in/subscription; LoDAM does not request a model API key.

```sh
npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.3.tar.gz install --client claude
```

This downloads the platform package, verifies its pinned size/SHA-256, extracts the bundled runtime, starts a standalone installer, verifies its authenticated local endpoint and opens the browser. Only then does it register `lodam-setup` in Claude's user configuration. No repository clone, GitHub sign-in, Java, Docker, PostgreSQL or Keycloak installation is required. The public bootstrap code is small; it does not contain the DAM source.

Start a **new Claude session**, accept its normal folder-trust prompt only for a folder you trust, then run `/mcp` and check `lodam-setup`. Claude does not check MCP servers in an untrusted folder. The setup browser is already open. The MCP attaches to that installer; closing or restarting the client does not close the standalone setup session. Tell Claude:

> Use lodam-setup to install LoDAM. Guide me through the local choices. After I approve the installation plan in the browser, complete installation, verify it and hand over. Stop when I need to sign in or complete MFA.

Enter passwords, owner details and recovery material only in the local browser. After verified handover, remove the temporary connection:

```sh
claude mcp remove --scope user lodam-setup
```

Then use the installed LoDAM application shortcut. Day-to-day DAM assistance has independent user/group permissions; setup does not grant permanent administrator access.

## Reopen the current local setup screen

If a browser tab was closed, this optional recovery command reopens a responding setup screen. It is not a required installation step:

```sh
npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.3.tar.gz open
```

Use the versioned URL: npm can reuse an older bootstrap from an unchanged `main` archive URL. Version 0.1.2 reads the owner-private current session, verifies its authenticated loopback endpoint and opens that session without printing the capability URL. It does not start another installer or approve changes. A closed session produces a fixed diagnostic instead. Do not post complete session links in chat or public issues.

This `open` command handles the current computer's default profile. Server/VM/Docker deployments need their own protected browser connection. That automatic connection path is **not implemented yet**; see [deployment profiles and required acceptance](docs/DEPLOYMENT-PROFILES.md). A desktop check does not establish server/container support.

## Codex and other compatible clients

For Codex, use the same installer with `--client codex`:

```sh
npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.3.tar.gz install --client codex
```

For clients with their own configuration interface, `--client none` installs the native program and prints local stdio JSON. Keep that JSON in client settings rather than model chat. A client must be able to launch a local MCP program. A cloud-only website without that capability cannot execute it directly.

## Computers and prerequisites

Windows x64, macOS Intel/Apple Silicon and Linux x64 packages are supplied. Windows extraction uses PowerShell, macOS uses the built-in `ditto`, and Linux needs `unzip`. Allow approximately 3 GiB free disk before bootstrap extraction, plus asset/backup space. The native installer checks at least 4 GiB RAM and 2 GiB remaining disk before provisioning. All services are local by default.

An older active installer without standalone ownership evidence is preserved; finish or cancel it before upgrading. The bootstrap does not silently take over active work. An existing Claude client entry is not silently replaced. If registration reports a conflict, inspect/remove the old `lodam-setup` entry through that client and rerun. Verified packages are reused after registration failures. Interrupted downloads are discarded; consumed setup binaries are not reused.

For a computer without Node/npm, download the matching compiled ZIP from [Releases](https://github.com/NeuraCodeSys/lodam-setup/releases), extract the whole package and open its native setup application. Node is a prerequisite of the npm bootstrap route, not of the installed DAM.

## Testing release status

The [current unsigned testing release](https://github.com/NeuraCodeSys/lodam-setup/releases/tag/testing-c6894d16e66c) contains all four native ZIPs and checksums from corrected source commit `c6894d16e66cb6b6175e0dd2d8dcd3427cd37e12`. Version 0.1.3 includes the installed-provider identity setup completion fix and the runtime Assistant route correction: signed-in MCP app by default, direct APIs only by explicit selection, and key-free local Ollama. A consumer subscription conversation remains in its compatible MCP app; subscription-backed in-browser chat is not implemented. Existing runtime MCP connections still have their separate short-lived group-scoped authorization.

For a replacement test installation, stop the old LoDAM launcher, preserve its customer folder, remove its old application shortcut and choose an empty folder in the new installer. The bootstrap is not an in-place library updater. Reinstalling an older version does not apply the correction.

The [first public testing release](https://github.com/NeuraCodeSys/lodam-setup/releases/tag/testing-a67429a244c9) is published with all four native ZIPs and checksums. The v0.1.2 bootstrap starts the companion independently of client lifetime; v0.1.0 only registered the client and is superseded. A Linux integration check downloaded the release, verified/extracted it, started its standalone companion, registered a channel-bound native command in Claude Code 2.1.337 and received a connected MCP health status without a model key. It also checked six tools, unapproved apply denial, private output, client removal and continued browser access after disconnect. The same downloaded package completed MCP-driven provisioning, owner MFA, handover, installer removal and ordinary restart. A separate real-process regression verified that the bootstrap caller can exit and 600 keepalives plus client reconnects do not break setup. No model conversation was run.

These are **unsigned testing builds**, not publisher-signed production releases. SHA-256 checks provide pinned package integrity; they are not publisher signing or notarization. Windows/macOS execution and actual consumer-client acceptance require their own recorded evidence. Respect operating-system and organization software policies.

## Local development and publication

Run `npm test` and `npm run test:coverage` locally with Node 24+. The current suite passes 44 Node tests with 87.14% line and 92.54% branch coverage overall; install, browser and startup helpers measure 100% line coverage. Four local Python publication tests pass with `python3 -B -m unittest discover -s scripts -p 'test_*.py'`. Tests cover failed checksums/sizes, download origins, platform selection, argument handling, cache recovery and registration boundaries using synthetic fixtures. Protocol and native Linux installation evidence for the compiled application is recorded with its release.

The optional `scripts/verify-claude-registration.mjs` accepts `LODAM_CLAUDE_CLI` and checks the actual CLI in a temporary configuration directory. `scripts/verify-public-release.mjs` additionally needs `LODAM_SYNTHETIC_FIXTURE=1` and a fresh `LODAM_PUBLIC_TEST_ROOT=/tmp/lodam-public-install-<name>` on Linux. It downloads real public binaries, so allow download/extraction space. Its synthetic client deliberately acknowledges only its own temporary test folder; the standalone startup binds its own protected Java profile; the customer bootstrap never changes trust settings. These tests make no model request.

For proxy-only networks, Node's `NODE_USE_ENV_PROXY=1` enables its existing proxy environment settings. The Cloud verification needed that setting. Do not disable TLS verification.

The manual publication workflow only promotes existing, locally verified compiled packages. It checks pinned sizes/checksums before exposing a draft release. It runs no tests, scans or source builds. Its temporary artifact URLs are a publisher transfer mechanism and are not used by customer installations. Never supply production credentials or customer data as workflow inputs. Future publication should use the publisher's approved artifact source and signing process.

This repository is proprietary. Public visibility grants no open-source license. Preserve the third-party notices shipped in compiled packages.

The optional local `scripts/verify-browser-session.mjs` accepts `LODAM_SYNTHETIC_FIXTURE=1`, `LODAM_JAVA_BINARY` and `LODAM_INSTALLER_JAR`. It checks the browser helper against a real temporary companion with a synthetic payload manifest, verifies closed-session rejection and performs no provisioning. Deployment profile changes remain subject to the gate above.

The real-companion `scripts/verify-independent-companion.mjs` regression uses the same synthetic-fixture/Java/JAR variables and confirms caller exit, managed-owner reuse, a profile containing spaces, 600 internal keepalives, MCP disconnect/reconnect and continued browser access. It provisions no customer data. Internal liveness pings no longer spend the controller's bounded operation budget; genuine operation and framing limits remain enforced. Setup closes on cancellation or handover, and installed runtime permissions remain separate.
