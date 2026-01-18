import { Agent, createTool, listMessages } from '@convex-dev/agent'
import { anthropic } from '@ai-sdk/anthropic'
import { components, api } from '../../_generated/api'
import { action, query } from '../../_generated/server'
import { v } from 'convex/values'
import { z } from 'zod'
import { authComponent } from '../../auth'

/**
 * Contracts AI Agent
 *
 * An AI assistant that helps users manage contracts workflow through natural language.
 * Runs inside Convex with automatic authentication - inherits user's JWT and scopes.
 *
 * Available capabilities:
 * - Query agreements, work queue, proposals
 * - Claim and complete workflow tasks
 * - Upload policies and examples
 * - Answer questions about workflow state
 */

// Define tools the agent can use (using createTool from agent SDK)
const listAgreements = createTool({
  args: z.object({}),
  description: 'List all agreements in the system with their status',
  handler: async (ctx) => {
    const agreements = await ctx.runQuery(
      api.workflows.contracts.api.agreements.listAllAgreements,
      {},
    )
    return agreements
  },
})

const getWorkQueue = createTool({
  args: z.object({}),
  description: 'Get all pending work items in the contracts work queue',
  handler: async (ctx) => {
    const queue = await ctx.runQuery(
      api.workflows.contracts.api.workItems.getContractsWorkQueue,
      {},
    )
    return queue
  },
})

const completeSetupPoliciesTask = createTool({
  args: z.object({
    workItemId: z.string(),
  }),
  description:
    'Complete the "Setup Policies" task. This triggers automatic LLM agreement generation.',
  handler: async (ctx, { workItemId }) => {
    await ctx.runMutation(api.workflows.contracts.api.workflow.completeWorkItem, {
      workItemId: workItemId as any,
      args: {
        name: 'setupPolicies' as any,
        payload: {
          policiesUploaded: 1,
          examplesUploaded: 0,
        },
      } as any,
    })

    return {
      success: true,
      message: 'Setup completed. LLM is now generating the agreement automatically.',
    }
  },
})

const createAgreement = createTool({
  args: z.object({
    title: z.string(),
    clientName: z.string(),
    agreementType: z.enum(['msa', 'sow', 'nda', 'other']),
  }),
  description: 'Create a new agreement to start the contracts workflow',
  handler: async (ctx, { title, clientName, agreementType }) => {
    const agreementId = await ctx.runMutation(
      api.workflows.contracts.api.agreements.createAgreement,
      {
        title,
        clientName,
        agreementType: agreementType as any,
      },
    )

    return {
      success: true,
      agreementId,
      message: `Agreement "${title}" created successfully. Check the work queue for the next task.`,
    }
  },
})

const contractsTools = {
  listAgreements,
  getWorkQueue,
  completeSetupPoliciesTask,
  createAgreement,
}

// Create the Contracts AI Agent
export const contractsAgent: any = new Agent(components.agent, {
  name: 'Contracts Assistant',
  languageModel: anthropic('claude-sonnet-4-5'),
  instructions: `You are a helpful AI assistant for the Contracts Workflow System.

You help users manage legal agreements through an automated workflow that includes:
1. Setup Policies - Select policy rules
2. Generate Agreement - LLM creates first version (automatic)
3. Upload Client Draft - User uploads client's version
4. Run Review - LLM reviews and creates proposals (automatic)
5. Apply Proposals - User accepts/rejects changes

You can:
- Check agreement status and list agreements
- View the work queue and claimed tasks
- Claim and complete workflow tasks
- Create new agreements
- Answer questions about the workflow

Always be helpful and explain what you're doing before using tools.
When users ask to complete a task, make sure you have all required information first.`,
  tools: contractsTools,
})

/**
 * Create a new conversation thread for the agent
 */
export const createAgentThread = action({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.getAuthUser(ctx)
    if (!user) {
      throw new Error('User not authenticated')
    }

    const { threadId } = await contractsAgent.createThread(ctx)

    return { threadId }
  },
})

/**
 * Send a message to the agent and get a response
 */
export const sendMessageToAgent = action({
  args: {
    threadId: v.string(),
    prompt: v.string(),
  },
  handler: async (ctx, { threadId, prompt }) => {
    const user = await authComponent.getAuthUser(ctx)
    if (!user) {
      throw new Error('User not authenticated')
    }

    const { thread } = await contractsAgent.continueThread(ctx, { threadId })
    const result = await thread.generateText({ prompt })

    return {
      text: result.text,
      toolCalls: [],
    }
  },
})

/**
 * Get messages for a thread (query)
 */
export const getThreadMessages = query({
  args: {
    threadId: v.string(),
  },
  handler: async (ctx, { threadId }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) {
      return []
    }

    const result = await listMessages(ctx, components.agent, {
      threadId,
      paginationOpts: { numItems: 100, cursor: null },
    })
    return result.page
  },
})
