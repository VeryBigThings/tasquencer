# Contracts Work Items MCP Server Setup

This custom MCP server exposes tools for AI agents to claim and complete work items in the contracts workflow.

## Quick Setup

### 1. Get Your JWT Token
- Log into the contracts app at http://localhost:3000
- Open DevTools → Application → Cookies
- Find the Better Auth JWT cookie and copy the token value

### 2. Configure in Claude Code

```bash
cd /Users/horva/Work/OSS/tasquencer/examples/contracts

claude mcp add-json contracts-work-items '{
  "type": "stdio",
  "command": "npm",
  "args": ["run", "mcp:contracts", "--prefix", "/Users/horva/Work/OSS/tasquencer/examples/contracts"],
  "env": {
    "CONVEX_URL": "https://brave-sheep-676.convex.cloud",
    "CONVEX_AUTH_TOKEN": "YOUR-JWT-TOKEN-HERE"
  }
}'
```

### 3. Verify

```bash
claude mcp list
# Should show: contracts-work-items

claude mcp get contracts-work-items
# Shows configuration
```

## Available Tools

### `getWorkQueue`
List all pending work items in the queue.

### `claimSetupPoliciesTask`
Claim the "Setup Policies" task for an agreement.
```json
{ "agreementId": "jd7..." }
```

### `completeSetupPoliciesTask`
Complete the setup policies task (triggers LLM generation).
```json
{ "workItemId": "kd7..." }
```

### `claimUploadClientDraftTask`
Claim the "Upload Client Draft" task.
```json
{ "agreementId": "jd7..." }
```

### `completeUploadClientDraftTask`
Upload client's draft and complete (triggers LLM review).
```json
{
  "workItemId": "kd7...",
  "clientDraftText": "MASTER SERVICE AGREEMENT\n\nThis agreement..."
}
```

### `claimApplyProposalsTask`
Claim the "Apply Proposals" task (returns proposals).
```json
{ "agreementId": "jd7..." }
```

### `completeApplyProposalsTask`
Accept/reject proposals and complete (finalizes agreement).
```json
{
  "workItemId": "kd7...",
  "decisions": [
    { "proposalId": "jd7...", "accept": true },
    { "proposalId": "jd8...", "accept": false }
  ]
}
```

## Usage Example

Ask Claude Code (in this directory):

```
"Use MCP to show me the work queue"
→ Calls: getWorkQueue

"Claim the setup policies task for agreement jd7abc123"
→ Calls: claimSetupPoliciesTask

"Complete it"
→ Calls: completeSetupPoliciesTask
→ LLM generates agreement automatically

"Show the queue again"
→ Next task should be uploadClientDraft

"Upload this client draft: [paste text]"
→ Calls: completeUploadClientDraftTask
→ LLM reviews and creates proposals

"Show proposals and accept all"
→ Calls: completeApplyProposalsTask
→ Workflow complete!
```

## Testing Manually

You can test the MCP server manually:

```bash
# Set env vars
export CONVEX_URL=https://brave-sheep-676.convex.cloud
export CONVEX_AUTH_TOKEN=your-jwt-token

# Run the server (it will block waiting for stdin)
npm run mcp:contracts

# In another terminal, send MCP requests via stdin
# (This is what Claude Code does automatically)
```

## Troubleshooting

**"Error: CONVEX_AUTH_TOKEN environment variable is required"**
- Make sure you set the JWT token in the Claude MCP configuration
- Token must be from a logged-in user with proper scopes

**"Error: Unauthenticated"**
- Your JWT token may have expired
- Log into the app again and get a fresh token
- Update the Claude MCP configuration with the new token

**"Task not found"**
- Check that the agreement exists
- Verify the task is in the work queue (not already completed)
- Use `getWorkQueue` tool first to see available tasks

## Security Notes

- JWT tokens expire after some time (need to refresh)
- All mutations still require proper authorization scopes
- MCP server runs with YOUR user identity
- Don't share your JWT token
