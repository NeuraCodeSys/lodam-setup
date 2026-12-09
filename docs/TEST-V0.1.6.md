# Test LoDAM setup v0.1.6

This unsigned testing release includes the setup transport/handoff changes from `2f2474a` and the review guards in application source `be72f2268435194cdfb151dee06e4d477cd5ec08`. The DAM runtime and catalog remain at schema 40.

1. Finish or cancel the previous setup session, then stop and close LoDAM. Retain the old library and its verified backup until the new one is checked. Remove the consumed connector if present: `codex mcp remove lodam-setup` (Claude Code: `claude mcp remove --scope user lodam-setup`).
2. With Node.js 24+ and your signed-in Codex CLI, run:

   ```sh
   npx --yes https://github.com/NeuraCodeSys/lodam-setup/archive/refs/tags/v0.1.6.tar.gz install --client codex
   ```

   Use `--client claude` for Claude Code. Without Node/npm, download the matching compiled ZIP from [the release](https://github.com/NeuraCodeSys/lodam-setup/releases/tag/testing-be72f2268435), extract the whole package and open its native setup application. No source clone or manual JAR replacement is required.
3. For the requested fresh test, select **Install a new library** and a new empty installation folder. Leave originals/PostgreSQL blank for local defaults or choose new empty suitable folders. A clean install creates an empty library; it does not migrate old assets.
4. Open a new client session and ask: “Use lodam-setup to guide and complete installation. Follow the tool's next-step reason. Stop when I need to enter private information, approve changes or complete sign-in/MFA.” The browser shows the connection badge and latest safe operation/status. Fill private choices locally, review them, check the approval box and click **Approve for AI assistant**. Tell the assistant to continue. No model API key is required for the client's subscription route.
5. The assistant applies the plan and polls progress. At **OWNER_SIGN_IN_REQUIRED**, click **Continue to owner sign-in**, complete sign-in/MFA and confirm first-owner access. Tell the assistant you are done. It must verify and hand over, then report **COMPLETED / NONE** before the temporary connection is removed. `READY` alone never means installation is finished.
6. Launch the ordinary DAM, verify the owner/library and storage locations, upload a small synthetic image and restart. Remove the consumed temporary setup MCP entry. A closed setup connection after confirmed completion is expected; it is not the day-to-day DAM assistant.

Safe next-step reasons are CHOICES_REQUIRED, APPLY_REQUIRED, OWNER_SIGN_IN_REQUIRED, VERIFICATION_REQUIRED and HANDOVER_REQUIRED. PARTIAL / CHECKS_INCOMPLETE means wait/poll; expired approval requires local renewal. The model cannot approve itself or complete passwords/MFA. Do not send session links, credentials or generated private client configuration through chat.

For local Ollama/model detection, external subscription MCP clients and group/role permissions, use the [v0.1.5 assistant instructions](TEST-V0.1.5.md#try-local-chat-without-a-model-key); those runtime capabilities are retained. Automatic runtime OAuth pairing/renewal, cloud-only website access to loopback, general schema-changing upgrades, production signing and multi-terabyte incremental backup remain separate work. The native updater accepts identical migration inventories; a stock schema-39 v0.1.4 source still requires a different verified migration procedure or a fresh empty installation.

Local checks for this installer change: 110 installer tests, 30 wizard tests, unchanged 85% coverage gates, 115/115 existing installer mutations killed, no issues reported by the local installer dependency scan, and a real companion-process disconnect/reconnect/600-keepalive check. Tests/scans ran locally only. Final Linux native-package acceptance passed from manual build `48381897740`: explicit browser approval, real owner sign-in/MFA, SDK completion delivery before cleanup and ordinary launcher restart. No manual JAR replacement or built-frontend adapter was used. Native Windows/macOS execution and actual paid-model conversations remain separate acceptance work.
