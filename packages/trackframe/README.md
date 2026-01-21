# @repo/trackframe

Unified protocol interfaces for Trackframe tracks.

## Overview

This package provides TypeScript interfaces and factories for implementing Trackframe tracks with AI-guided capabilities. It defines three core protocols:

1. **Workflow Protocol** - Action orchestration and execution
2. **Data Access Protocol** - CRUD operations and querying
3. **Document Retrieval Protocol** - Semantic search and document management

These protocols are composed into a single `ITrackFrameProtocol` interface that provides a complete API for AI agents to interact with tracks.

## Installation

```bash
npm install @repo/trackframe
```

## Usage

### Importing Protocols

```typescript
import {
  ITrackFrameProtocol,
  IWorkflowProtocol,
  IDataAccessProtocol,
  IDocumentRetrievalProtocol,
  ProtocolContext,
} from '@repo/trackframe';
```

### Implementing a Track

```typescript
import { ITrackFrameProtocol } from '@repo/trackframe';

class MyTrack implements ITrackFrameProtocol {
  workflows: IWorkflowProtocol;
  data: IDataAccessProtocol;
  documents: IDocumentRetrievalProtocol;

  constructor() {
    this.workflows = new MyWorkflowAdapter();
    this.data = new MyDataAccessAdapter();
    this.documents = new MyDocumentRetrievalAdapter();
  }
}
```

### Using MCP Tools Factory

```typescript
import { MCPToolsFactory } from '@repo/trackframe/factories/mcp';

// Create track instance
const track = new MyTrack();

// Get context provider
const getContext = async (): Promise<ProtocolContext> => {
  return {
    user: {
      id: userId,
      roles: userRoles,
    },
  };
};

// Register all tools
const factory = new MCPToolsFactory(server, track, getContext);
factory.registerAll();
```

## Protocols

### Workflow Protocol (3 methods)

- `getActions(entityId, executableOnly, context)` - Get available actions
- `executeAction(entityId, actionName, actionArgs, context)` - Execute an action
- `getActionsHistory(entityId, limit, offset, context)` - Get action history

### Data Access Protocol (6 methods)

- `getModels(context)` - Get all models with schemas
- `getById(modelName, id, context)` - Get single document
- `query(modelName, criteria, context)` - Query with filters
- `create(modelName, data, context)` - Create document
- `update(modelName, filters, data, context)` - Update documents
- `delete(modelName, filters, context)` - Delete documents

### Document Retrieval Protocol (6 methods)

- `indexDocument(document, context)` - Index document for search
- `semanticSearch(query, context)` - Search by meaning
- `findSimilar(query, context)` - Find similar documents
- `getDocumentById(id, context)` - Get single document
- `deleteDocument(id, context)` - Delete document
- `getDocumentCount(namespace, filters, context)` - Count documents

## Documentation

See `.claude/docs/` in the root repository for detailed protocol documentation:

- `WORKFLOW_PROTOCOL.md` - Workflow actions protocol
- `DATA_ACCESS_PROTOCOL.md` - Data access protocol
- `DOCUMENT_RETRIEVAL_PROTOCOL.md` - Document retrieval protocol
- `TRACKFRAME_PROTOCOL.md` - Unified trackframe protocol

## License

MIT
