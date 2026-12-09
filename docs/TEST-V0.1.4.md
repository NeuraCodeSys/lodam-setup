# Test LoDAM v0.1.4

This is an unsigned testing release. Linux installation and protocol evidence is recorded below. Windows and macOS packages are available but have not completed native execution acceptance.

## Clean installation

1. Stop and close the old LoDAM launcher. Retain the old installation, originals and database folders and a verified backup until you have checked the replacement. A clean install creates an empty library; it does not migrate the old one.
2. If your client still lists the consumed setup connector, remove it with `codex mcp remove lodam-setup`, or `claude mcp remove --scope user lodam-setup` for Claude Code. Close the old setup session before starting another.
3. With Node.js 24+ and your signed-in Codex CLI, run:

   ```sh
   npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.4.tar.gz install --client codex
   ```

   Use `--client claude` for Claude Code. If Node/npm is unavailable, download the matching compiled ZIP from [the testing release](https://github.com/NeuraCodeSys/lodam-setup/releases/tag/testing-a162b59bf682), extract the whole package and open its native setup application.
4. The setup browser opens. Choose **Install a new library** and new empty installation, original-assets and PostgreSQL folders. Enter organization and owner details privately. Review the resolved storage paths before approving.
5. Open a new client session and ask:

   > Use lodam-setup to complete my approved LoDAM installation, verify it and hand over. Stop when I need to sign in or complete MFA.

   The assistant cannot approve its own plan. Complete local approval, sign-in and MFA in the browser. Keep passwords, recovery codes and session links out of chat.
6. After handover, use the installed application launcher. Verify **Settings → Storage and database locations**, upload a synthetic image, check its preview and export, then restart LoDAM and check that they remain available. Remove the consumed setup MCP entry from the client.

## Test installed group and permission assistance

Setup authority ends at handover. The installed DAM has a separate, group-bound assistant connection.

1. As an administrator, open **Assistant → Assistant permissions**. Enable connections, choose a permission group and permitted scopes, and explicitly select the group/claim operation checkboxes you want to test. Review and confirm the profile. A profile cannot grant authority beyond the signed-in user's existing access.
2. Keep **Use my signed-in AI app** selected. Create an assistant connection with that profile. Expand **Local MCP client connection settings** and configure the compatible local client privately for the installation's `/mcp` endpoint. The LoDAM access credential is separate from a model-provider API key; it currently expires within 15 minutes. Keep it out of chat. Automatic runtime OAuth pairing/refresh is not implemented.
3. Select a scope and a task under **Local task input**. Enter sensitive group/member/claim selections there. Review and approve writes locally, then ask the connected client to execute the approved task. Group creation with initial members or roles also requires the respective membership/role checkboxes.
4. Check the resulting group in Access and the separate assistant control history. Repeat with a read-only profile: unchecked writes must be unavailable or denied. Revoke the connection and check that further calls fail. Claim policy changes require a fresh sign-in; the assistant cannot invent claim evidence.

The current administrative tasks manage groups, membership, scope roles and claim mappings. They do not claim unrestricted identity-provider user provisioning or a live paid-model conversation test. Subscription-backed browser chat is not implemented; use the signed-in local client. The advanced direct-API/local-model option is separate.

## Recorded verification

Application source: `a162b59bf6821b2720d103932c53d7884cf429ef`; manual compile/package build `48311355646`. Publication run `48317988430` promoted four hash-verified native packages. GitHub ran no tests or scans.

The final Linux package completed a fresh installation with selected original/database folders, real owner sign-in/MFA, handover, installer removal, ordinary restart and library checks. Actual SDK/browser checks exercised all six administrative MCP capabilities, permission checkboxes, local approval, denied unchecked operations, narrowed discovery, revocation and redacted control history. Local tests also verified existing-library update preservation and isolated restore.

After publication, the public Linux package was downloaded anonymously, size/SHA-256 checked, extracted and registered with actual Claude Code 2.1.337. Its health check connected without a model key; six setup tools, approval denial, reference-only output, client removal and continued browser access after disconnect passed. The pinned `npx …/v0.1.4.tar.gz --version` returned `0.1.4`. No paid-model conversation was made.

The current ZIP backup/update route is for smaller installations and has a 100,000-entry inventory limit. Multi-terabyte incremental backup, production signing/notarization, native Windows/macOS acceptance and automatic server/container browser connectivity remain separate work.
