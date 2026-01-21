/**
 * MCP Tools Factory
 *
 * Generates MCP tools from a Trackframe Protocol implementation.
 * Automatically exposes all protocol methods as MCP tools.
 *
 * @version 0.1.0
 */

import type { ITrackFrameProtocol, ProtocolContext } from '../../protocols/index.js';

/**
 * MCP Server interface (minimal definition)
 */
export interface MCPServer {
  addTool(definition: ToolDefinition, handler: ToolHandler): void;
}

/**
 * Tool definition for MCP
 */
export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
}

/**
 * Tool handler function
 */
export type ToolHandler = (args: any) => Promise<any>;

/**
 * MCP Tools Factory
 *
 * Generates MCP tools from a Trackframe Protocol implementation.
 * Automatically exposes all protocol methods as MCP tools.
 */
export class MCPToolsFactory {
  constructor(
    private server: MCPServer,
    private track: ITrackFrameProtocol,
    private getContext: () => Promise<ProtocolContext>
  ) {}

  /**
   * Register all protocol methods as MCP tools
   */
  registerAll(): void {
    this.registerWorkflowTools();
    this.registerDataTools();
    this.registerDocumentTools();
  }

  /**
   * Register workflow action tools
   */
  registerWorkflowTools(): void {
    // Tool: getActions
    this.server.addTool(
      {
        name: 'getActions',
        description: 'Get available workflow actions for an entity',
        inputSchema: {
          type: 'object',
          properties: {
            entityId: {
              type: 'string',
              description: 'Entity ID (e.g., agreement ID)',
            },
            executableOnly: {
              type: 'boolean',
              description: 'Only return executable actions',
              default: true,
            },
          },
          required: ['entityId'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.workflows.getActions(
          args.entityId,
          args.executableOnly ?? true,
          context
        );
      }
    );

    // Tool: executeAction
    this.server.addTool(
      {
        name: 'executeAction',
        description: 'Execute a workflow action',
        inputSchema: {
          type: 'object',
          properties: {
            entityId: {
              type: 'string',
              description: 'Entity ID',
            },
            actionName: {
              type: 'string',
              description: 'Action name',
            },
            actionArgs: {
              type: 'object',
              description: 'Action arguments',
              additionalProperties: true,
            },
          },
          required: ['entityId', 'actionName', 'actionArgs'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.workflows.executeAction(
          args.entityId,
          args.actionName,
          args.actionArgs,
          context
        );
      }
    );

    // Tool: getActionsHistory
    this.server.addTool(
      {
        name: 'getActionsHistory',
        description: 'Get workflow action execution history',
        inputSchema: {
          type: 'object',
          properties: {
            entityId: {
              type: 'string',
              description: 'Entity ID',
            },
            limit: {
              type: 'number',
              description: 'Maximum results',
              default: 50,
            },
            offset: {
              type: 'number',
              description: 'Offset for pagination',
              default: 0,
            },
          },
          required: ['entityId'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.workflows.getActionsHistory(
          args.entityId,
          args.limit,
          args.offset,
          context
        );
      }
    );
  }

  /**
   * Register data access tools
   */
  registerDataTools(): void {
    // Tool: getModels
    this.server.addTool(
      {
        name: 'getModels',
        description: 'Get all data models with their schemas',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      async () => {
        const context = await this.getContext();
        return await this.track.data.getModels(context);
      }
    );

    // Tool: getById
    this.server.addTool(
      {
        name: 'getById',
        description: 'Get a single document by ID',
        inputSchema: {
          type: 'object',
          properties: {
            modelName: {
              type: 'string',
              description: 'Model/table name',
            },
            id: {
              type: 'string',
              description: 'Document ID',
            },
          },
          required: ['modelName', 'id'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.data.getById(args.modelName, args.id, context);
      }
    );

    // Tool: query
    this.server.addTool(
      {
        name: 'query',
        description: 'Query documents with filters, sorting, and pagination',
        inputSchema: {
          type: 'object',
          properties: {
            modelName: {
              type: 'string',
              description: 'Model/table name',
            },
            criteria: {
              type: 'object',
              description: 'Query criteria',
              properties: {
                filters: {
                  type: 'object',
                  properties: {
                    operator: { type: 'string', enum: ['and', 'or'] },
                    filters: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          field: { type: 'string' },
                          operator: { type: 'string' },
                          value: {},
                        },
                        required: ['field', 'operator', 'value'],
                      },
                    },
                  },
                },
                index: { type: 'string' },
                order: {
                  type: 'object',
                  properties: {
                    field: { type: 'string' },
                    direction: { type: 'string', enum: ['asc', 'desc'] },
                  },
                },
                limit: { type: 'number' },
                cursor: { type: 'string' },
              },
            },
          },
          required: ['modelName', 'criteria'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.data.query(
          args.modelName,
          args.criteria,
          context
        );
      }
    );

    // Tool: create
    this.server.addTool(
      {
        name: 'create',
        description: 'Create a new document',
        inputSchema: {
          type: 'object',
          properties: {
            modelName: {
              type: 'string',
              description: 'Model/table name',
            },
            data: {
              type: 'object',
              description: 'Document data',
              additionalProperties: true,
            },
          },
          required: ['modelName', 'data'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.data.create(
          args.modelName,
          args.data,
          context
        );
      }
    );

    // Tool: update
    this.server.addTool(
      {
        name: 'update',
        description: 'Update documents matching filters',
        inputSchema: {
          type: 'object',
          properties: {
            modelName: {
              type: 'string',
              description: 'Model/table name',
            },
            filters: {
              type: 'object',
              description: 'Filters to match documents',
              properties: {
                operator: { type: 'string', enum: ['and', 'or'] },
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      operator: { type: 'string' },
                      value: {},
                    },
                  },
                },
              },
            },
            data: {
              type: 'object',
              description: 'Data to update',
              additionalProperties: true,
            },
          },
          required: ['modelName', 'filters', 'data'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.data.update(
          args.modelName,
          args.filters,
          args.data,
          context
        );
      }
    );

    // Tool: delete
    this.server.addTool(
      {
        name: 'delete',
        description: 'Delete documents matching filters',
        inputSchema: {
          type: 'object',
          properties: {
            modelName: {
              type: 'string',
              description: 'Model/table name',
            },
            filters: {
              type: 'object',
              description: 'Filters to match documents',
              properties: {
                operator: { type: 'string', enum: ['and', 'or'] },
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      operator: { type: 'string' },
                      value: {},
                    },
                  },
                },
              },
            },
          },
          required: ['modelName', 'filters'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.data.delete(
          args.modelName,
          args.filters,
          context
        );
      }
    );
  }

  /**
   * Register document retrieval tools
   */
  registerDocumentTools(): void {
    // Tool: indexDocument
    this.server.addTool(
      {
        name: 'indexDocument',
        description: 'Index a document for semantic search',
        inputSchema: {
          type: 'object',
          properties: {
            namespace: { type: 'string' },
            title: { type: 'string' },
            content: { type: 'string' },
            filterValues: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  value: { type: 'string' },
                },
              },
            },
            importance: { type: 'number', minimum: 0, maximum: 1 },
          },
          required: ['namespace', 'title', 'content'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.documents.indexDocument(args, context);
      }
    );

    // Tool: semanticSearch
    this.server.addTool(
      {
        name: 'semanticSearch',
        description: 'Search documents by semantic meaning',
        inputSchema: {
          type: 'object',
          properties: {
            namespace: { type: 'string' },
            query: { type: 'string' },
            limit: { type: 'number' },
            minScore: { type: 'number', minimum: 0, maximum: 1 },
            filters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  value: { type: 'string' },
                },
              },
            },
            chunkContext: {
              type: 'object',
              properties: {
                before: { type: 'number' },
                after: { type: 'number' },
              },
            },
          },
          required: ['namespace', 'query'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.documents.semanticSearch(args, context);
      }
    );

    // Tool: findSimilar
    this.server.addTool(
      {
        name: 'findSimilar',
        description: 'Find documents similar to a given document',
        inputSchema: {
          type: 'object',
          properties: {
            documentId: { type: 'string' },
            namespace: { type: 'string' },
            limit: { type: 'number' },
            minScore: { type: 'number' },
            filters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  value: { type: 'string' },
                },
              },
            },
          },
          required: ['documentId', 'namespace'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.documents.findSimilar(args, context);
      }
    );

    // Tool: getDocumentById
    this.server.addTool(
      {
        name: 'getDocumentById',
        description: 'Get a document by ID',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
          required: ['id'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.documents.getDocumentById(args.id, context);
      }
    );

    // Tool: deleteDocument
    this.server.addTool(
      {
        name: 'deleteDocument',
        description: 'Delete a document',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
          required: ['id'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.documents.deleteDocument(args.id, context);
      }
    );

    // Tool: getDocumentCount
    this.server.addTool(
      {
        name: 'getDocumentCount',
        description: 'Count documents in a namespace',
        inputSchema: {
          type: 'object',
          properties: {
            namespace: { type: 'string' },
            filters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  value: { type: 'string' },
                },
              },
            },
          },
          required: ['namespace'],
        },
      },
      async (args: any) => {
        const context = await this.getContext();
        return await this.track.documents.getDocumentCount(
          args.namespace,
          args.filters,
          context
        );
      }
    );
  }
}
