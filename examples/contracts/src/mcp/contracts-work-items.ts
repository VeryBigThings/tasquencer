#!/usr/bin/env node
/**
 * Custom MCP Server for Contracts Work Items
 *
 * Exposes tools for AI agents to claim and complete human work items,
 * acting as an alternative to UI actions.
 *
 * Authentication: Uses Better Auth JWT token via CONVEX_AUTH_TOKEN env var
 *
 * Tools exposed:
 * - claimSetupPoliciesTask - Claim setup policies task
 * - completeSetupPoliciesTask - Complete setup policies task
 * - completeUploadClientDraftTask - Upload client draft and complete
 * - completeApplyProposalsTask - Apply proposal decisions and complete
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { ConvexHttpClient } from 'convex/browser'
import { api } from '../../convex/_generated/api.js'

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

// Create MCP server
const server = new Server(
  {
    name: 'contracts-work-items',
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
    {
      name: 'claimSetupPoliciesTask',
      description:
        'Claim the "Setup Policies" task for an agreement. This is the first manual step in the workflow.',
      inputSchema: {
        type: 'object',
        properties: {
          agreementId: {
            type: 'string',
            description: 'The agreement ID to find the setup policies task for',
          },
        },
        required: ['agreementId'],
      },
    },
    {
      name: 'completeSetupPoliciesTask',
      description:
        'Complete the "Setup Policies" task. Assumes policies are already uploaded. This triggers automatic LLM agreement generation.',
      inputSchema: {
        type: 'object',
        properties: {
          workItemId: {
            type: 'string',
            description: 'The work item ID to complete',
          },
          policiesUploaded: {
            type: 'number',
            description: 'Number of policies uploaded',
          },
          examplesUploaded: {
            type: 'number',
            description: 'Number of examples uploaded',
          },
        },
        required: ['workItemId', 'policiesUploaded', 'examplesUploaded'],
      },
    },
    {
      name: 'claimUploadClientDraftTask',
      description:
        'Claim the "Upload Client Draft" task for an agreement. This is the step where you upload the client\'s version.',
      inputSchema: {
        type: 'object',
        properties: {
          agreementId: {
            type: 'string',
            description: 'The agreement ID to find the upload task for',
          },
        },
        required: ['agreementId'],
      },
    },
    {
      name: 'completeUploadClientDraftTask',
      description:
        'Upload the client\'s draft text and complete the task. This triggers automatic LLM review and proposal generation.',
      inputSchema: {
        type: 'object',
        properties: {
          workItemId: {
            type: 'string',
            description: 'The work item ID to complete',
          },
          clientDraftText: {
            type: 'string',
            description: 'The full text of the client\'s agreement draft',
          },
        },
        required: ['workItemId', 'clientDraftText'],
      },
    },
    {
      name: 'claimApplyProposalsTask',
      description:
        'Claim the "Apply Proposals" task for an agreement. Returns the list of proposals that need decisions.',
      inputSchema: {
        type: 'object',
        properties: {
          agreementId: {
            type: 'string',
            description: 'The agreement ID to find the apply proposals task for',
          },
        },
        required: ['agreementId'],
      },
    },
    {
      name: 'completeApplyProposalsTask',
      description:
        'Accept or reject LLM proposals and complete the task. Finalizes the agreement.',
      inputSchema: {
        type: 'object',
        properties: {
          workItemId: {
            type: 'string',
            description: 'The work item ID to complete',
          },
          decisions: {
            type: 'array',
            description: 'Array of proposal decisions',
            items: {
              type: 'object',
              properties: {
                proposalId: {
                  type: 'string',
                  description: 'The proposal ID',
                },
                accept: {
                  type: 'boolean',
                  description: 'True to accept, false to reject',
                },
              },
              required: ['proposalId', 'accept'],
            },
          },
        },
        required: ['workItemId', 'decisions'],
      },
    },
    {
      name: 'getWorkQueue',
      description:
        'Get all pending work items in the contracts work queue. Shows what tasks are available to claim.',
      inputSchema: {
        type: 'object',
        properties: {},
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
    // Get Work Queue
    if (name === 'getWorkQueue') {
      const queue = await convexClient.query(
        api.workflows.contracts.api.workItems.getContractsWorkQueue,
        {},
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(queue, null, 2),
          },
        ],
      }
    }

    // Claim Setup Policies Task
    if (name === 'claimSetupPoliciesTask') {
      const queue = await convexClient.query(
        api.workflows.contracts.api.workItems.getContractsWorkQueue,
        {},
      )

      const workItem = queue.find(
        (item: any) =>
          item.agreement?._id === (args as any).agreementId &&
          item.taskName.toLowerCase().includes('setup'),
      )

      if (!workItem) {
        throw new Error(
          `Setup policies task not found for agreement ${(args as any).agreementId}`,
        )
      }

      await convexClient.mutation(
        api.workflows.contracts.api.workflow.startWorkItem,
        {
          workItemId: workItem.workItemId as any,
          args: { name: 'setupPolicies' } as any,
        },
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                workItemId: workItem.workItemId,
                status: 'claimed',
                agreementTitle: workItem.agreement?.title,
              },
              null,
              2,
            ),
          },
        ],
      }
    }

    // Complete Setup Policies Task
    if (name === 'completeSetupPoliciesTask') {
      const taskArgs = args as any
      await convexClient.mutation(
        api.workflows.contracts.api.workflow.completeWorkItem,
        {
          workItemId: taskArgs.workItemId as any,
          args: {
            name: 'setupPolicies' as any,
            payload: {
              policiesUploaded: taskArgs.policiesUploaded,
              examplesUploaded: taskArgs.examplesUploaded,
            }
          } as any
        },
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                status: 'completed',
                message:
                  'Setup policies task completed. LLM will auto-generate agreement.',
                nextTask: 'generateAgreement (automatic)',
              },
              null,
              2,
            ),
          },
        ],
      }
    }

    // Claim Upload Client Draft Task
    if (name === 'claimUploadClientDraftTask') {
      const queue = await convexClient.query(
        api.workflows.contracts.api.workItems.getContractsWorkQueue,
        {},
      )

      const workItem = queue.find(
        (item: any) =>
          item.agreement?._id === (args as any).agreementId &&
          item.taskName.toLowerCase().includes('upload'),
      )

      if (!workItem) {
        throw new Error(
          `Upload client draft task not found for agreement ${(args as any).agreementId}`,
        )
      }

      await convexClient.mutation(
        api.workflows.contracts.api.workflow.startWorkItem,
        {
          workItemId: workItem.workItemId as any,
          args: { name: 'uploadClientDraft' } as any,
        },
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                workItemId: workItem.workItemId,
                status: 'claimed',
                agreementTitle: workItem.agreement?.title,
              },
              null,
              2,
            ),
          },
        ],
      }
    }

    // Complete Upload Client Draft Task
    if (name === 'completeUploadClientDraftTask') {
      const taskArgs = args as any
      await convexClient.mutation(
        api.workflows.contracts.api.workflow.completeWorkItem,
        {
          workItemId: taskArgs.workItemId as any,
          args: {
            name: 'uploadClientDraft' as any,
            payload: {
              clientDraftStorageId: 'text-only' as any,
              clientDraftText: taskArgs.clientDraftText,
            }
          } as any,
        },
      )

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                status: 'completed',
                message: 'Client draft uploaded. LLM will auto-review and generate proposals.',
                nextTask: 'runReview (automatic)',
              },
              null,
              2,
            ),
          },
        ],
      }
    }

    // Claim Apply Proposals Task
    if (name === 'claimApplyProposalsTask') {
      const queue = await convexClient.query(
        api.workflows.contracts.api.workItems.getContractsWorkQueue,
        {},
      )

      const taskArgs = args as any
      const workItem = queue.find(
        (item: any) =>
          item.agreement?._id === taskArgs.agreementId &&
          item.taskName.toLowerCase().includes('apply'),
      )

      if (!workItem) {
        throw new Error(
          `Apply proposals task not found for agreement ${taskArgs.agreementId}`,
        )
      }

      await convexClient.mutation(
        api.workflows.contracts.api.workflow.startWorkItem,
        { workItemId: workItem.workItemId as any, args: { name: 'applyProposals' } as any },
      )

      // Get proposals - need to query the proposals API
      const agreement = workItem.agreement
      if (!agreement) {
        throw new Error('Agreement not found')
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                workItemId: workItem.workItemId,
                status: 'claimed',
                agreementTitle: agreement.title,
                message: 'Use the UI or query proposals separately to see the list',
              },
              null,
              2,
            ),
          },
        ],
      }
    }

    // Complete Apply Proposals Task
    if (name === 'completeApplyProposalsTask') {
      const taskArgs = args as any
      const decisions = taskArgs.decisions as Array<{ proposalId: string; accept: boolean }>

      const acceptedIds = decisions.filter(d => d.accept).map(d => d.proposalId)
      const rejectedIds = decisions.filter(d => !d.accept).map(d => d.proposalId)

      await convexClient.mutation(
        api.workflows.contracts.api.workflow.completeWorkItem,
        {
          workItemId: taskArgs.workItemId as any,
          args: {
            name: 'applyProposals' as any,
            payload: {
              acceptedProposalIds: acceptedIds as any,
              rejectedProposalIds: rejectedIds as any,
              finalStatus: 'approved' as any,
            }
          } as any,
        },
      )

      const appliedCount = acceptedIds.length
      const rejectedCount = rejectedIds.length

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                status: 'completed',
                appliedCount,
                rejectedCount,
                message: `Applied ${appliedCount} proposals, rejected ${rejectedCount}. Workflow complete.`,
              },
              null,
              2,
            ),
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
  console.error('Contracts Work Items MCP server running')
}

main().catch((error) => {
  console.error('Failed to start MCP server:', error)
  process.exit(1)
})
