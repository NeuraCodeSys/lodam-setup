# Test LoDAM v0.1.5

This unsigned testing release includes the simplified assistant and local-model changes merged in application `832306e`, plus private client configuration guidance and a key-free fresh chat default. Application source is `160de95282424e8ec7756f12640130936eb0f846`.

## Start a fresh installation

1. If the previous setup still asks for **Start my library**, complete its handover first, then stop and close LoDAM. Close or finish any old setup session before starting another. Keep the old library and a verified backup until you have checked the new one.
2. Remove the consumed setup connector if it still exists: `codex mcp remove lodam-setup`, or `claude mcp remove --scope user lodam-setup`.
3. With Node.js 24+ and your signed-in Codex CLI, run:

   ```sh
   npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.5.tar.gz install --client codex
   ```

   Use `--client claude` for Claude Code. Without Node/npm, download the matching compiled ZIP from [the testing release](https://github.com/NeuraCodeSys/lodam-setup/releases/tag/testing-160de9528242), extract the whole package and open its native setup application.
4. Choose **Install a new library** and a new empty installation folder, under your home directory, such as `~/.local/share/lodam-test-v015` on Linux (enter its full absolute path in the installer). Leave originals and PostgreSQL folders blank for installation-local defaults, or choose separate new empty suitable folders. A clean installation creates a new catalog and owner; it does not migrate the old library. Use a filesystem with suitable permissions/locking for PostgreSQL and private configuration. Do not format a drive to run this test.
5. Enter owner and organization details privately, review the actual locations, and approve locally. In a new client session ask: “Complete my approved LoDAM setup, verify it and hand over. Stop when I need to sign in or complete MFA.” Finish sign-in, MFA, confirmation and handover in the browser. Do not send passwords, recovery codes or session links through chat.
6. Launch the ordinary installed application. Verify Settings locations, upload a small synthetic image, check its preview/export, restart, and confirm the same owner/library remains available. Remove the consumed temporary setup MCP entry from the client.

The build adds migration 40 for model endpoints. The current native updater only accepts identical migration inventories; it must reject a stock v0.1.4 schema-39 source. Do not overwrite or downgrade an existing database or use a manually replaced JAR as proof that the public installer changed. General schema-changing upgrades remain separate work.

## Try local chat without a model key

Open Assistant. A fresh account starts in browser chat with **Local Ollama** selected. Ollama and a compatible downloaded model must already be running; they are optional services, not bundled model weights. Choose a permitted profile/scope, select **Detect local models**, choose a returned model, review the destination disclosure and send a message. The DAM creates its own group-bound connection automatically when needed. There is no model API-key field for Ollama.

For LM Studio, llama.cpp, vLLM or another OpenAI-compatible service, choose **Local / OpenAI-compatible service**. An administrator configures the service address, then users can detect its advertised models. A local service may not need a key; an authenticated or hosted service may require its own credentials. URLs allow HTTPS or loopback HTTP; loopback refers to the DAM computer. Ollama can also use an administrator-configured HTTPS endpoint. If saved settings exist, they retain the user's chosen provider/model.

Suggestions do not grant permissions or execute changes. Complete sensitive inputs and previews locally and explicitly approve writes. No live model/backend capability is inferred merely from a model name.

## Try your subscription or another MCP host

Expand **External AI apps (MCP) & active connections** and select **External AI app via MCP (subscription or local client)**. Choose a current-group profile and create a named connection. The name is a label, not a provider connection.

Expand **Local MCP client connection settings**. It shows the full `/mcp` URL, Streamable HTTP transport and bearer authentication. Select a Gemini CLI, Codex or Claude Code configuration example, then expand **Show private client configuration**. Merge that entry into your private client settings without replacing other entries, then restart/reconnect the client. Other MCP-capable hosts can use the same endpoint/header details. A local model needs an MCP-capable host to call tools; it does not speak MCP simply by being a model.

The issued LoDAM credential is separate from any model-provider API key. Keep it and the generated configuration out of chat, screenshots and public reports. It expires within 15 minutes or the remaining validated DAM-session lifetime; replace it with a new connection after expiry. Automatic runtime OAuth pairing/renewal is not implemented. A cloud-only website needs its own connector support and a protected route to LoDAM; it cannot reach this computer's loopback address directly.

## Verify permission boundaries

As an administrator, expand **Assistant permissions, model endpoints & control history**. Choose an enabled group you belong to, a profile and scope, and check exactly the permitted operations. Review and save, then create a new connection: profile changes invalidate older credentials.

To test group administration, enable the relevant directory/create/settings/membership/scope-role/claim-mapping checkboxes as needed. Group creation with initial members or roles also requires the respective membership/role permissions. Administrator status does not bypass group membership. A read-only profile must not discover or execute unchecked writes. Local approval remains required; revocation must reject further calls. Claim policy changes require a fresh sign-in and cannot fabricate provider evidence. Review the separate redacted assistant control history.

## Verification boundaries

Local gates: 952 Java tests; 257 frontend tests; unchanged minimum 85% coverage; 2305/2305 backend mutations killed; seven targeted frontend mutations rejected; three local Java dependency scans found no issues. The running merged backend/current UI passed six administrative MCP operations and a synthetic Ollama/model-discovery plus SDK/client-configuration flow. Protocol fixtures do not establish live inference or every client/version/plan. GitHub only builds/promotes compiled artifacts; no tests or scans run there.

Production signing/notarization, native Windows/macOS acceptance, live provider/model conversations, automatic server/container browser connectivity, general schema-changing upgrades and multi-terabyte incremental backup remain separate acceptance work. Current offline ZIP backups have a 100,000-entry limit.


Final package acceptance: manual build `48367310711` compiled the selected source. Its Linux package was independently hash/inventory checked and installed into a new empty catalog with separate originals/PostgreSQL folders. Real owner sign-in/MFA, handover, temporary-installer removal and ordinary restart passed. The installed frontend/backend then passed the full local-model discovery/Ollama protocol/client-configuration/SDK route check and all six administrative MCP capability/denial/revocation checks without a UI adapter or manual JAR replacement. Responses came from a synthetic model protocol fixture, not real inference.
