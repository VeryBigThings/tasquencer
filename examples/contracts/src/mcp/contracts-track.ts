#!/usr/bin/env node
/**
 * Contracts Track MCP Server
 *
 * Exposes trackframe protocols for contracts workflow via MCP.
 * Provides standardized tools for workflow actions and data access.
 *
 * Authentication: Uses Better Auth JWT token via CONVEX_AUTH_TOKEN env var
 *
 * Tools exposed (15 total):
 *
 * Workflow (3 tools):
 * - getActions - Get available workflow actions for an agreement
 * - executeAction - Execute a workflow action
 * - getActionsHistory - Get action execution history
 *
 * Data Access (6 tools):
 * - getModels - Get all data models with schemas
 * - getById - Get a single document by ID
 * - query - Query documents with filters, sorting, pagination
 * - create - Create a new document
 * - update - Update documents matching filters
 * - delete - Delete documents matching filters
 *
 * Document Retrieval (6 tools - stubs):
 * - All throw "not implemented" errors
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { ConvexHttpClient } from 'convex/browser'
import { ContractsTrack } from '../../convex/workflows/contracts/protocols/ContractsTrack.js'
import { extractProtocolContext } from '../../convex/workflows/contracts/protocols/context.js'

// Environment configuration
const CONVEX_URL = process.env.CONVEX_URL
const AUTH_TOKEN = process.env.CONVEX_AUTH_TOKEN

if (!CONVEX_URL) {
  console.error('Error: CONVEX_URL environment variable is required')
  process.exit(1)
}

if (!AUTH_TOKEN) {
  console.error('Error: CONVEX_AUTH_TOKEN environment variable is required')
  console.error('Extract JWT from browser cookies and set as env var')
  process.exit(1)
}

// Initialize authenticated Convex client
const convexClient = new ConvexHttpClient(CONVEX_URL)
convexClient.setAuth(AUTH_TOKEN)

// Create Contracts Track
const track = new ContractsTrack(convexClient)

// Create MCP server
const server = new Server(
  {
    name: 'contracts-track',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  },
)

// Define available tools
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // Workflow Tools
    {
      name: 'getActions',
      description: 'Get available workflow actions for an agreement',
      inputSchema: {
        type: 'object',
        properties: {
          entityId: {
            type: 'string',
            description: 'Agreement ID',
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
    {
      name: 'executeAction',
      description: 'Execute a workflow action',
      inputSchema: {
        type: 'object',
        properties: {
          entityId: {
            type: 'string',
            description: 'Agreement ID',
          },
          actionName: {
            type: 'string',
            description: 'Action name (e.g., complete_setupPolicies)',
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
    {
      name: 'getActionsHistory',
      description: 'Get workflow action execution history',
      inputSchema: {
        type: 'object',
        properties: {
          entityId: {
            type: 'string',
            description: 'Agreement ID',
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
    // Data Access Tools
    {
      name: 'getModels',
      description: 'Get all data models with their schemas',
      inputSchema: {
        type: 'object',
        properties: {},
      },
    },
    {
      name: 'getById',
      description: 'Get a single document by ID',
      inputSchema: {
        type: 'object',
        properties: {
          modelName: {
            type: 'string',
            description: 'Model/table name (e.g., agreements, policyRules)',
          },
          id: {
            type: 'string',
            description: 'Document ID',
          },
        },
        required: ['modelName', 'id'],
      },
    },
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
    {
      name: 'deleteDocuments',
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
  ],
}))

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params

  if (!args) {
    throw new Error('Missing arguments')
  }

  try {
    // Get protocol context for authorization
    const context = await extractProtocolContext(AUTH_TOKEN, convexClient)

    // Workflow Tools
    if (name === 'getActions') {
      const result = await track.workflows.getActions(
        args.entityId as string,
        args.executableOnly ?? true,
        context,
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    }

    if (name === 'executeAction') {
      const result = await track.workflows.executeAction(
        args.entityId as string,
        args.actionName as string,
        args.actionArgs as Record<string, any>,
        context,
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    }

    if (name === 'getActionsHistory') {
      const result = await track.workflows.getActionsHistory(
        args.entityId as string,
        args.limit as number | undefined,
        args.offset as number | undefined,
        context,
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    }

    // Data Access Tools
    if (name === 'getModels') {
      const result = await track.data.getModels(context)

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    }

    if (name === 'getById') {
      const result = await track.data.getById(
        args.modelName as string,
        args.id as string,
        context,
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    }

    if (name === 'query') {
      const result = await track.data.query(
        args.modelName as string,
        args.criteria as any,
        context,
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    }

    if (name === 'create') {
      const result = await track.data.create(
        args.modelName as string,
        args.data as Record<string, any>,
        context,
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    }

    if (name === 'update') {
      const result = await track.data.update(
        args.modelName as string,
        args.filters as any,
        args.data as Record<string, any>,
        context,
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    }

    if (name === 'deleteDocuments') {
      const result = await track.data.delete(
        args.modelName as string,
        args.filters as any,
        context,
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    }

    throw new Error(`Unknown tool: ${name}`)
  } catch (error: any) {
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${error.message || String(error)}`,
        },
      ],
      isError: true,
    }
  }
})

// Start server
async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('Contracts Track MCP server running')
  console.error('Tools registered: 9 (3 workflow + 6 data)')
}

main().catch((error) => {
  console.error('Failed to start MCP server:', error)
  process.exit(1)
})
