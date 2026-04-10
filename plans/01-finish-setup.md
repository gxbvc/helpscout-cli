# helpscout-cli Implementation Plan

CLI for interacting with the Help Scout customer support platform. Primary use case: managing support tickets for Stacks Audio (`support@stacks.audio`).

## API Reference

- **Base URL:** `https://api.helpscout.net/v2/`
- **Auth:** OAuth2 (client credentials flow) — no user login needed for app-level access
- **Docs:** https://developer.helpscout.com/mailbox-api/
- **Beacon ID (for reference):** `7989f814-9385-40f6-bda6-5b1d585a311d`

## Environment Variables

```env
HELPSCOUT_APP_ID=                   # OAuth2 app ID (create at Help Scout → My Apps)
HELPSCOUT_APP_SECRET=               # OAuth2 app secret
```

OAuth2 client credentials flow: `POST https://api.helpscout.net/v2/oauth2/token` with `grant_type=client_credentials`. Token expires after 48h — cache in memory or file.

## Commands to Implement

### Phase 1 — Read Conversations

1. **`helpscout-cli conversations list`** — List conversations (tickets)
   - `--status active|pending|closed|all` (default: active)
   - `--mailbox <id>` — Filter by mailbox
   - `--assigned <email>` — Filter by assignee
   - `--tag <tag>` — Filter by tag
   - `--limit 25`
   - `--query "search text"` — Search conversations
   - Output: `{ok, data: [{id, number, subject, status, state, createdAt, customerEmail, assignee, threadCount, preview}]}`

2. **`helpscout-cli conversations get <ID>`** — Get conversation with threads
   - Output: `{ok, data: {id, number, subject, status, customer, threads: [{id, type, body, createdBy, createdAt}], tags, customFields}}`

3. **`helpscout-cli mailboxes`** — List mailboxes
   - Output: `{ok, data: [{id, name, email}]}`
   - Need this to find the mailbox ID for `support@stacks.audio`

4. **`helpscout-cli customers search <email>`** — Look up customer by email
   - Output: `{ok, data: {id, firstName, lastName, emails, conversationCount}}`

### Phase 2 — Actions

5. **`helpscout-cli conversations reply <ID> --text "message"`** — Reply to a conversation
   - `--status active|pending|closed` — Optionally change status
   - `--draft` — Save as draft instead of sending

6. **`helpscout-cli conversations note <ID> --text "internal note"`** — Add internal note

7. **`helpscout-cli conversations close <ID>`** — Close a conversation
8. **`helpscout-cli conversations assign <ID> --to <userId>`** — Assign conversation
9. **`helpscout-cli conversations tag <ID> --add "tag1,tag2"`** — Add tags

### Phase 3 — Stats & Bulk

10. **`helpscout-cli stats`** — Mailbox statistics
    - Active conversations, avg response time, conversations by status
    - Uses Reports API: `https://api.helpscout.net/v2/reports/`

11. **`helpscout-cli conversations create`** — Create a new conversation
    - `--to <email>` `--subject "subject"` `--text "body"`

## Implementation Notes

- OAuth2 token caching: store token + expiry in `~/.helpscout-token.json` or in-memory per invocation
- Help Scout API uses cursor-based pagination via `_links.next` in response
- Rate limit: 400 req/min — plenty for CLI use
- The Beacon ID (`7989f814-...`) is for the embedded widget only; the API uses separate OAuth credentials
- Conversation threads can contain HTML — consider stripping tags for CLI display and providing `--raw` for full HTML
- The Reports API requires a separate OAuth scope — may need to request it when creating the app

## Build & Register

```bash
cd ~/tools/helpscout-cli
npm install && npm run build && npm link
cp .env.example .env  # fill in HELPSCOUT_APP_ID and HELPSCOUT_APP_SECRET
# git init, gh repo create, add to sync.sh + AGENTS.md
```
