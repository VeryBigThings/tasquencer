# MCP Authentication Setup

This guide explains how to set up stable, long-lived authentication for MCP servers that doesn't invalidate on page refresh.

## Problem

Better Auth's `convex_jwt` cookie regenerates on every page load with a fresh `iat` timestamp, invalidating MCP server authentication tokens.

## Solution

Use a **custom JWT provider** specifically for MCP authentication:
- Web app continues using Better Auth (unchanged)
- MCP servers use custom-signed JWTs with stable `iat` timestamps
- Same user ID always generates the same JWT (until expiry)

## Setup Steps

### 1. Get Your User ID

Sign in to the app, open browser console, and run:

```javascript
JSON.parse(atob(document.cookie.split('better-auth.convex_jwt=')[1].split(';')[0].split('.')[1])).sub
```

Copy the `sub` value (your userId).

### 2. Generate MCP Token

```bash
pnpm mcp:generate-token <userId> <email> 30
```

Example:
```bash
pnpm mcp:generate-token k574pyjtkahwgkdckddmvnfshh7zdshp marko@example.com 30
```

This will:
- Generate RS256 signing keys (saved to `.mcp-keys/`)
- Create a stable JWT token (30 day expiry)
- Output setup instructions

### 3. Configure Convex

Set the JWKS environment variable (copy from script output):

```bash
npx convex env set MCP_JWKS \
  '{"keys":[{...}]}'
```

### 4. Update MCP Config

Update `~/.claude.json` with the generated JWT:

```json
{
  "projects": {
    "/Users/horva/Work/OSS/tasquencer": {
      "mcpServers": {
        "contracts-track": {
          "env": {
            "CONVEX_AUTH_TOKEN": "eyJhbGci...your-generated-jwt"
          }
        }
      }
    }
  }
}
```

### 5. Restart Claude Code

The MCP server will now use the stable JWT for authentication.

## How It Works

### Dual Auth Providers

`convex/auth.config.ts` configures two providers:

1. **Better Auth** - For web app users (handles page auth, rotation, etc.)
2. **Custom JWT** - For MCP servers only (stable tokens, no rotation)

### Stable Token Generation

The custom JWT uses a **stable `iat` timestamp** derived from the userId hash:

```typescript
const stableIat = Math.floor(userIdHash / 100)
```

This ensures:
- Same userId → same `iat` → **same JWT string**
- Token doesn't change when regenerated
- Valid for 30 days (or custom expiry)

### Security

- Private keys stored in `.mcp-keys/` (gitignored)
- JWKS (public keys) served from Convex at `/mcp-jwks`
- Tokens scoped to `aud: "contracts-mcp"` (separate from web app)

## Regenerating Tokens

To regenerate the same stable token (e.g., after expiry):

```bash
pnpm mcp:generate-token <same-userId> <email> 30
```

Using the same userId will produce the **exact same JWT**, making updates seamless.

## Troubleshooting

### Script fails with "CryptoKey not extractable"
- Fixed in current version (uses `extractable: true`)

### "JWKS not found" error from Convex
- Run: `npx convex env set MCP_JWKS '<jwks-json>'`

### MCP tools return auth errors
- Verify JWT is set in `~/.claude.json`
- Check JWT hasn't expired
- Restart Claude Code after updating config
