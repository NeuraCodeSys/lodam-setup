# Installation connection profiles

Required product behavior covers a local desktop, customer server/VM and Docker deployment. These share the setup workflow but need different owner-browser connections. A target's localhost address is not a usable browser address on another machine or outside its container.

## Current implementation boundary

| Profile                                        | Current evidence                                                                                      | Remaining support requirement                                                                            |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Direct Linux desktop / same-host headless test | Native installation/MFA/handover/restart; actual Claude CLI connection; owner browser endpoint checks | Actual customer desktop and Codex session troubleshooting                                                |
| Windows/macOS desktop                          | Compiled native packages; protocol and argument fixtures                                              | Native device execution and full installer acceptance                                                    |
| Server or VM accessed from another computer    | Headless Linux services tested from the same network namespace                                        | Automatic protected browser connection, remote sign-in/callbacks, recovery and restart acceptance        |
| Docker on the browser host                     | No supported container installation profile yet                                                       | Container packaging, persistent volumes, host-only port mapping and outside-container browser acceptance |
| Docker on a remote server                      | No supported remote container profile yet                                                             | All container checks plus authenticated host connection and complete remote browser flow                 |

Server/VM/container connection handling is an unfinished installation requirement. It must not be described as supported merely because a native build or an MCP status call passes. These profiles are required before claiming broad deployment support.

## Required connection behavior

1. Determine where the MCP client, installation worker, browser, application and identity provider run. Present the concrete target/connection plan to the local owner. Do not infer the browser origin from an arbitrary Host/forwarded header.
2. A direct desktop keeps setup on loopback. `lodam-setup open` checks the current private channel and authenticates a direct loopback request before opening it. It returns no capability URL or credential to a model or terminal output. It does not configure remote connections.
3. A local Docker profile must distinguish container listening and browser addresses. A service may need to listen on its container interface, while the host mapping remains loopback-only by default. Container loopback binding alone cannot receive a normal Docker host port mapping.
4. A remote server/VM or Docker host needs an authenticated protected connection, such as an owner-approved SSH tunnel or an approved private HTTPS gateway. Setup must create/check the browser connection and open the correct local/private endpoint. Do not publish bootstrap to the internet as a shortcut.
5. The connection must cover the whole installation: setup UI, application, identity-provider login/MFA and callbacks, handover and the installed application's subsequent access. Forwarding only the setup page is insufficient. Verify exact issuer, origins, TLS and redirect behavior from the actual browser location.
6. Host/key/account inputs and local connection credentials stay in the protected owner UI. MCP receives bounded statuses and opaque references. No arbitrary model-supplied SSH/shell commands, Docker socket or widened host authority are added.
7. Detect missing services, namespace mismatch, blocked forwarding, stale session and expired authority separately. Retrying or reconnecting must not duplicate provisioning or renew approval. Preserve installation checkpoints and audit/control history.
8. Persist the catalog, originals, identity/configuration, secrets and audit data outside disposable containers. Verify backup, restore, upgrades and rollback for that profile. Do not assume Docker is preinstalled or silently install privileged host services.

## Acceptance gate

Use a browser outside the target/container network namespace. Complete owner choices, approval, real login/MFA, library creation, handover/removal, ordinary restart and fresh login. Test interruption and reconnect without duplicated work. Confirm unapproved browsers and revoked sessions fail, host ports stay private by default, model-visible results/logs contain no protected values, and no operator must guess ports or paste a capability URL into model chat. Record actual target OS/architecture, transport and evidence for each claimed profile.
