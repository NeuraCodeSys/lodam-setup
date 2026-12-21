# LoDAM Setup

Install the proprietary LoDAM DAM from the matching native package. Application source stays private.

## Current native testing download

[Download signed Linux x64 — push 78](https://github.com/NeuraCodeSys/lodam-setup/releases/tag/testing-bc9337511ff1). Its archive, signed update descriptor and all payload hashes were independently verified before publication. Source: `bc9337511ff16e9277c10473bb462d5e488f98dd`.

The public Linux update catalog now points to this release. Existing compatible installations can use **Application update → Check for updates**; discovery does not need SSH or a GitHub login. This does not establish that a particular installation has already received its notification.

The Apple Silicon Mac candidate is built and submitted to Apple; approval is pending. Windows and Intel Mac packaging fixes are undergoing local verification. Their download links will be added after verification. Windows will remain unsigned.

Portable encrypted recovery remains a separate next-batch draft and is excluded from this installer. Native packages include their product runtimes; physical platform and live provider acceptance remain separate from replica checks.

## Historical npm bootstrap

The pinned v0.1.9 instructions below install that historical release, not push 78. Use the current native Linux download above for this testing update. The versioned bootstrap and its immutable metadata remain available for reproducing older setup flows.

## Install with Claude Code

Use a normal terminal with **Node.js 24 or newer**, npm and your Claude Code CLI installed. Claude uses its own sign-in/subscription; LoDAM does not request a model API key.

```sh
npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.9.tar.gz install --client claude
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
npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.9.tar.gz open
```

Use the versioned URL: npm can reuse an older bootstrap from an unchanged `main` archive URL. Version 0.1.2 reads the owner-private current session, verifies its authenticated loopback endpoint and opens that session without printing the capability URL. It does not start another installer or approve changes. A closed session produces a fixed diagnostic instead. Do not post complete session links in chat or public issues.

This `open` command handles the current computer's default profile. Server/VM/Docker deployments need their own protected browser connection. That automatic connection path is **not implemented yet**; see [deployment profiles and required acceptance](docs/DEPLOYMENT-PROFILES.md). A desktop check does not establish server/container support.

## Codex and other compatible clients

For Codex, use the same installer with `--client codex`:

```sh
npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.9.tar.gz install --client codex
```

For clients with their own configuration interface, `--client none` installs the native program and prints local stdio JSON. Keep that JSON in client settings rather than model chat. A client must be able to launch a local MCP program. A cloud-only website without that capability cannot execute it directly.

## Computers and prerequisites

Windows x64, macOS Intel/Apple Silicon and Linux x64 packages are supplied. Windows extraction uses PowerShell, macOS uses the built-in `ditto`, and Linux needs `unzip`. Allow approximately 3 GiB free disk before bootstrap extraction, plus asset/backup space. The native installer checks at least 4 GiB RAM and 2 GiB remaining disk before provisioning. All services are local by default.

An older active installer without standalone ownership evidence is preserved; finish or cancel it before upgrading. The bootstrap does not silently take over active work. An existing Claude client entry is not silently replaced. If registration reports a conflict, inspect/remove the old `lodam-setup` entry through that client and rerun. Verified packages are reused after registration failures. Interrupted downloads are discarded; consumed setup binaries are not reused.

For a computer without Node/npm, download the matching compiled ZIP from [Releases](https://github.com/NeuraCodeSys/lodam-setup/releases), extract the whole package and open its native setup application. Node is a prerequisite of the npm bootstrap route, not of the installed DAM.

## Testing release status

The current testing build comes from source commit `17774b82cd635c8a3d411f90263a16d88b9560d7`, published as [testing-17774b82cd63](https://github.com/NeuraCodeSys/lodam-setup/releases/tag/testing-17774b82cd63). Version 0.1.9 pre-fills a safe backup `.zip` destination in the in-place update form (also accepting writable folders and `~/` paths), fixes duplicate Antigravity MCP registration across legacy/global configs, separates expired/revoked entries into a collapsed past-connections drawer, and revokes prior same-name connections on one-click reconnect — building on v0.1.8's zero-copy-paste runtime MCP connectors and v0.1.7's one-click setup connectors. The catalog remains schema 40, so existing v0.1.5–v0.1.8 installations can update in place while preserving assets, catalog data, accounts and MFA.

See [the v0.1.6 setup test steps](docs/TEST-V0.1.6.md). The final Linux package passed a clean installation using the browser approval handoff, real owner sign-in/MFA and SDK-driven verification/handover. The SDK received `COMPLETED / NONE` before transport cleanup; the named library then survived an ordinary restart. No manual JAR replacement or UI adapter was used. These remain unsigned testing builds. Native Windows/macOS execution and live-model conversations require separate evidence.

### Clean reinstall

A clean install creates a new empty library and new owner setup. Stop and close the old LoDAM launcher. Keep a verified backup and retain/rename the old installation and storage folders until the replacement is checked. Remove a consumed setup connector with `codex mcp remove lodam-setup` (or `claude mcp remove --scope user lodam-setup`), then run the pinned install command above. Choose **Install a new library**, an empty installation folder and empty asset/PostgreSQL folders. Enter owner details privately, review, complete MFA and hand over. Existing nonempty storage folders are not an import/migration mechanism. Delete old data only when you have chosen to discard it or verified its recovery.

### Update an existing library

**Version 0.1.5 introduces catalog migration 40. The current native updater rejects a stock v0.1.4 schema-39 installation. Use a fresh empty installation for this test; do not overwrite or downgrade its database.** A JAR manually installed on one computer does not update the public installer.

For a source and target with identical catalog migration inventories, the same native package offers **Update an existing library**. The bootstrap can select that screen directly:

```sh
npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.9.tar.gz update --client codex
```

Use `--client claude` for Claude Code. `update` without a client opens the guided browser update without registering a client. Select the existing installation and a new private backup file outside its folders. Stop and close LoDAM before applying. Local review/approval remains required; no new owner or organization is created. The current updater accepts identical catalog migrations, PostgreSQL major and Keycloak version; other migrations require separate verified procedures. It keeps a startup barrier during interruption and restores the previous program/settings if its pre-handover readiness validation fails.

The current ZIP backup/update path is intended for smaller installations and has a 100,000-entry inventory limit. Multi-terabyte libraries require a separately verified online database/WAL and incremental-originals strategy; the package does not claim that large-scale backup acceptance.

Version 0.1.4 completed a fresh installation from the final GitHub-built Linux package with separate originals/PostgreSQL folders, real owner sign-in and MFA, setup handover/removal, ordinary restart, upload, preview, export and audit checks. Its installed runtime passed all six administrative MCP capabilities through the actual protocol and local browser approval, including denied unchecked permissions, narrowed profile discovery, revocation, redacted control history and private desktop/mobile storage settings. All four platform packages had their source commit and payload hashes checked; Windows/macOS native execution remains unverified. Existing-library update preservation and isolated restore checks ran locally. No live paid-model conversation was run.

For version 0.1.3, the public Linux package was downloaded anonymously, checked and extracted, then registered with actual Claude Code 2.1.337 and reported a connected MCP health status without a model key. The check covered six tools, unapproved apply denial, private output, client removal and continued browser access after disconnect. The same package completed MCP-driven provisioning, owner MFA, handover, installer removal and ordinary restart. Its installed identity wizard then completed the bundled-provider flow with HTTP 200; an immediate repeat returned the same result with one completion audit and preserved administrator access. The packaged Assistant also passed its key-free MCP route and synthetic Ollama protocol checks. No live model or subscription conversation was run. A separate real-process regression covers caller exit, 600 keepalives and client reconnects.

These are **unsigned testing builds**, not publisher-signed production releases. SHA-256 checks provide pinned package integrity; they are not publisher signing or notarization. Windows/macOS execution and actual consumer-client acceptance require their own recorded evidence. Respect operating-system and organization software policies.

## Local development and publication

Run `npm test` and `npm run test:coverage` locally with Node 24+. The current suite passes 45 Node tests with 86.25% line, 91.53% branch and 95% function coverage overall. Four local Python publication tests pass with `python3 -B -m unittest discover -s scripts -p 'test_*.py'`. Tests cover failed checksums/sizes, download origins, platform selection, argument handling, cache recovery and registration boundaries using synthetic fixtures. Protocol and native Linux installation evidence for the compiled application is recorded with its release.

The optional `scripts/verify-claude-registration.mjs` accepts `LODAM_CLAUDE_CLI` and checks the actual CLI in a temporary configuration directory. `scripts/verify-public-release.mjs` additionally needs `LODAM_SYNTHETIC_FIXTURE=1` and a fresh `LODAM_PUBLIC_TEST_ROOT=/tmp/lodam-public-install-<name>` on Linux. It downloads real public binaries, so allow download/extraction space. Its synthetic client deliberately acknowledges only its own temporary test folder; the standalone startup binds its own protected Java profile; the customer bootstrap never changes trust settings. These tests make no model request.

For proxy-only networks, Node's `NODE_USE_ENV_PROXY=1` enables its existing proxy environment settings. The Cloud verification needed that setting. Do not disable TLS verification.

The manual publication workflow only promotes existing, locally verified compiled packages. It checks pinned sizes/checksums before exposing a draft release. It runs no tests, scans or source builds. Its temporary artifact URLs are a publisher transfer mechanism and are not used by customer installations. Never supply production credentials or customer data as workflow inputs. Future publication should use the publisher's approved artifact source and signing process.

This repository is proprietary. Public visibility grants no open-source license. Preserve the third-party notices shipped in compiled packages.

The optional local `scripts/verify-browser-session.mjs` accepts `LODAM_SYNTHETIC_FIXTURE=1`, `LODAM_JAVA_BINARY` and `LODAM_INSTALLER_JAR`. It checks the browser helper against a real temporary companion with a synthetic payload manifest, verifies closed-session rejection and performs no provisioning. Deployment profile changes remain subject to the gate above.

The real-companion `scripts/verify-independent-companion.mjs` regression uses the same synthetic-fixture/Java/JAR variables and confirms caller exit, managed-owner reuse, a profile containing spaces, 600 internal keepalives, MCP disconnect/reconnect and continued browser access. It provisions no customer data. Internal liveness pings no longer spend the controller's bounded operation budget; genuine operation and framing limits remain enforced. Setup closes on cancellation or handover, and installed runtime permissions remain separate.
