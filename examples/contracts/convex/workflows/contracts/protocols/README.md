# Trackframe Protocol Implementation for Contracts Workflow

This directory contains the trackframe protocol implementation for the contracts workflow.

## Architecture

The implementation follows the trackframe protocol architecture:

1. **Protocols** - Three protocol adapters implementing trackframe interfaces:
   - `WorkflowProtocolAdapter.ts` - Maps work items to executable actions
   - `DataAccessProtocolAdapter.ts` - Provides CRUD operations with model handlers
   - `DocumentRetrievalProtocolAdapter.ts` - Stub for future RAG integration

2. **Track Composition** - `ContractsTrack.ts` composes all protocols

3. **MCP Server** - `src/mcp/contracts-track.ts` exposes protocols via MCP tools

## Files

- `context.ts` - Extracts ProtocolContext from JWT token
- `WorkflowProtocolAdapter.ts` - Workflow action discovery and execution
- `DataAccessProtocolAdapter.ts` - Data access with authorization
- `DocumentRetrievalProtocolAdapter.ts` - Document retrieval stub
- `ContractsTrack.ts` - Main composition
- `README.md` - This file

## Known Limitations

### Data Access Protocol

The DataAccessProtocolAdapter currently calls Convex functions that are not fully exposed as public API endpoints. This works for the MCP server use case (using ConvexHttpClient), but needs the following API endpoints to be created for production:

**Agreements API (`convex/workflows/contracts/api/agreements.ts`):**
- ✅ `listAllAgreements` - query (exists)
- ✅ `getAgreement` - query (exists)
- ✅ `createAgreement` - mutation (exists)
- ❌ `updateAgreement` - mutation (needs to be created)
- ❌ `deleteAgreement` - mutation (soft delete via status)

**Versions API (`convex/workflows/contracts/api/versions.ts` - new file):**
- ❌ `getVersionById` - query
- ❌ `listVersions` - query
- ❌ `createVersion` - mutation
- ❌ `updateVersion` - mutation
- ❌ `archiveVersion` - mutation

**Policies API (`convex/workflows/contracts/api/policies.ts` - exists but needs additions):**
- ✅ `listPolicies` - query (exists)
- ✅ `uploadPolicy` - mutation (exists)
- ❌ `getPolicyById` - query
- ❌ `updatePolicy` - mutation
- ❌ `deletePolicy` - mutation

**Examples API (`convex/workflows/contracts/api/examples.ts` - new file):**
- ❌ `getExampleById` - query
- ❌ `listExamples` - query
- ❌ `createExample` - mutation
- ❌ `updateExample` - mutation
- ❌ `deleteExample` - mutation

**Proposals API (`convex/workflows/contracts/api/proposals.ts` - exists):**
- ✅ `getProposal` - query (exists)
- ✅ `getProposalsForAgreement` - query (exists)
- ❌ `createProposal` - mutation
- ❌ `updateProposalStatus` - mutation

### Next Steps

1. **Create missing API endpoints** - Add queries/mutations wrapping domain functions
2. **Update adapter to use API paths** - Change `api.workflows.contracts.db.*` calls to proper API endpoints
3. **Add comprehensive tests** - Test each protocol adapter with real data
4. **Document API patterns** - Create conventions for exposing domain functions as API endpoints

## Usage

### Starting the MCP Server

```bash
export CONVEX_URL="https://your-deployment.convex.cloud"
export CONVEX_AUTH_TOKEN="your-jwt-token"
pnpm mcp:track
```

### MCP Tools Exposed

The factory generates 15 tools:

**Workflow (3 tools):**
- `getActions` - Get available actions for an agreement
- `executeAction` - Execute a workflow action
- `getActionsHistory` - Get action execution history

**Data Access (6 tools):**
- `getModels` - Get model schemas
- `getById` - Get document by ID
- `query` - Query with filters
- `create` - Create document
- `update` - Update documents
- `delete` - Delete documents

**Document Retrieval (6 tools - stubs):**
- All throw "not implemented" errors

### Example Usage

```typescript
// In Claude Code via MCP

// Discover available actions
const actions = await getActions({ entityId: "agreement123", executableOnly: true })

// Execute an action
await executeAction({
  entityId: "agreement123",
  actionName: "complete_setupPolicies",
  actionArgs: { policiesUploaded: 2, examplesUploaded: 1 }
})

// Query data
const agreements = await query({
  modelName: "agreements",
  criteria: {
    filters: {
      operator: "and",
      filters: [{ field: "status", operator: "eq", value: "draft" }]
    }
  }
})
```

## Authorization

All operations check user scopes via `ProtocolContext`:

- **Read operations**: `contracts:staff` (base scope)
- **Write operations**:
  - Agreements: `contracts:admin:write`
  - Policies/Examples: `contracts:admin:write`
  - Proposals: `contracts:review:write`

## Future Enhancements

1. **RAG Integration** - Implement DocumentRetrievalProtocolAdapter with Convex RAG component
2. **Action History** - Integrate @repo/audit component for rich history
3. **Query Performance** - Optimize in-memory filtering with proper indexes
4. **Backward Compatibility** - Migration guide from old MCP server to trackframe
