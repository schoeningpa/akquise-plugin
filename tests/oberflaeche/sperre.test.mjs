// The plugin hook is the hard lock: it blocks tools that send, delete or change settings in
// the mailbox, Teams or SharePoint, in the terminal as well as in the web page.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOOKS = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../plugins/akquise/hooks/hooks.json");
const matchers = JSON.parse(fs.readFileSync(HOOKS, "utf8")).hooks.PreToolUse.map((h) => {
  assert.deepEqual(h.hooks, [{ type: "command", command: "exit 2" }]);
  return new RegExp(h.matcher);
});
const blocked = (name) => matchers.some((re) => re.test(name));

const MS = "mcp__claude_ai_Microsoft_365__";
const GM = "mcp__claude_ai_Gmail__";

test("hook blocks sending, deleting and mailbox or Teams settings", () => {
  for (const n of [
    `${GM}send_message`,
    `${GM}trash_thread`,
    `${GM}create_filter`,
    `${GM}update_vacation_settings`,
    `${MS}outlook_send_mail`,
    `${MS}outlook_send_draft`,
    `${MS}outlook_forward_mail`,
    `${MS}outlook_batch_delete_messages`,
    `${MS}outlook_create_event`,
    // Andreas, KL-15 review 12.12.
    `${MS}teams_reply_channel_message`,
    `${MS}teams_create_chat`,
    `${MS}outlook_set_vacation`,
    `${MS}outlook_create_filter`,
    `${MS}outlook_set_automatic_replies`,
    `${MS}outlook_create_inbox_rule`,
    `${MS}teams_send_chat_message`,
    `${MS}teams_post_channel_message`,
    `${MS}teams_add_member`,
    `${MS}sharepoint_upload_file`,
  ]) {
    assert.ok(blocked(n), n);
  }
});

test("hook lets through what the tool needs: reading the mailbox and drafts", () => {
  for (const n of [
    `${GM}create_draft`,
    `${GM}update_draft`,
    `${GM}search_threads`,
    `${GM}get_thread`,
    `${GM}list_drafts`,
    `${MS}outlook_create_draft`,
    `${MS}outlook_create_reply_draft`,
    `${MS}outlook_create_reply_all_draft`,
    `${MS}outlook_update_draft`,
    `${MS}outlook_email_search`,
    `${MS}read_resource`,
    `${MS}get_me`,
    `${MS}teams_list_chats`,
    `${MS}sharepoint_search`,
    "Read",
    "Bash",
  ]) {
    assert.ok(!blocked(n), n);
  }
});
