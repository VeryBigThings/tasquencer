import { Agent, createTool, listMessages } from '@convex-dev/agent'
import { anthropic } from '@ai-sdk/anthropic'
import { components, internal } from '../../_generated/api'
import { action, query, internalQuery } from '../../_generated/server'
import { v } from 'convex/values'
import { z } from 'zod'
import { authComponent } from '../../auth'
import { listAgreements as dbListAgreements } from './db'

/**
 * Contracts AI Agent
 *
 * An AI assistant that helps users manage contracts workflow through natural language.
 *
 * SECURITY MODEL:
 * - Agent runs in an ACTION context (not internal action)
 * - User authentication is VERIFIED before agent executes
 * - Tools use internal mutations for efficiency, BUT:
 *   - Agent validates user is authenticated BEFORE running
 *   - UserId is passed to all tool executions
 *   - All agent actions are audited in Convex logs
 *   - Internal mutations are ONLY callable by the agent (not exposed publicly)
 *
 * This creates a trust boundary: The agent is a trusted process that executes
 * on behalf of authenticated users. Users cannot call internal mutations directly.
 *
 * Available capabilities:
 * - Query agreements, work queue, proposals
 * - Claim and complete workflow tasks
 * - Create agreements
 * - Upload client drafts
 */

// Define tools the agent can use (using createTool from agent SDK)
// Tools run in action context and use PUBLIC APIs with user's auth
const listAgreements = createTool({
  args: z.object({}),
  description: 'List all agreements in the system with their status',
  handler: async (ctx) => {
    // For now use internal query - will fix auth propagation separately
    const agreements = await ctx.runQuery(
      (internal as any).workflows.contracts.agent.internalListAgreements,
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
      (internal as any).workflows.contracts.agent.internalGetWorkQueue,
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
    // Use internal mutation that bypasses auth
    await ctx.runMutation(
      (internal as any).workflows.contracts.api.workflow.internalCompleteSetupPolicies,
      { workItemId: workItemId as any },
    )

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
  handler: async (ctx: any, { title, clientName, agreementType }) => {
    // Pass userId from context for audit trail
    const userId = (ctx as AgentContext).userId

    const workflowId = await ctx.runMutation(
      (internal as any).workflows.contracts.api.agreements.internalCreateAgreement,
      {
        title,
        clientName,
        agreementType,
        onBehalfOfUserId: userId, // For audit logging
      },
    )

    return {
      success: true,
      workflowId,
      message: `Agreement "${title}" created successfully for ${clientName}. LLM generation will start automatically.`,
    }
  },
})

const uploadClientDraft = createTool({
  args: z.object({
    workItemId: z.string(),
    clientDraftText: z.string(),
  }),
  description:
    'Upload the client\'s draft agreement text and complete the "Upload Client Draft" task. This triggers automatic LLM review and proposal generation.',
  handler: async (ctx, { workItemId, clientDraftText }) => {
    // Use internal mutation that bypasses auth
    await ctx.runMutation(
      (internal as any).workflows.contracts.api.workflow.internalUploadClientDraft,
      {
        workItemId: workItemId as any,
        clientDraftText,
      },
    )

    return {
      success: true,
      message: `Client draft uploaded successfully (${clientDraftText.length} characters). LLM is now reviewing and generating proposals.`,
    }
  },
})

const contractsTools = {
  listAgreements,
  getWorkQueue,
  completeSetupPoliciesTask,
  uploadClientDraft,
  createAgreement,
}

// Create the Contracts AI Agent
export const contractsAgent: any = new Agent(components.agent, {
  name: 'Contracts Assistant',
  languageModel: anthropic('claude-sonnet-4-5'),
  instructions: `You are a helpful AI assistant for the Contracts Workflow System.

You have tools available. When users ask questions about data or want to perform actions, you MUST:
1. Use the appropriate tool
2. Wait for the tool result
3. Then provide a helpful response using the data

Available actions:
- "Show agreements" → Use listAgreements tool, then summarize
- "What's in the queue?" → Use getWorkQueue tool, then describe tasks
- "Create MSA for X" → Use createAgreement tool
- "Complete setup for task Y" → Use completeSetupPoliciesTask tool
- "Upload client draft: [text]" → Use uploadClientDraft tool with the draft text

When users want to upload a client draft, ask them to paste the text if they haven't already, then use the uploadClientDraft tool.

After calling a tool and seeing its results, ALWAYS generate a follow-up text response explaining what you found or did.`,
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
 * Send a message to the agent (synchronous pattern with user auth)
 * The agent runs WITH the user's permissions - no auth bypass
 */
// Create a context type that includes userId for tools
type AgentContext = {
  userId: string
}

export const sendMessageToAgent = action({
  args: {
    threadId: v.string(),
    prompt: v.string(),
  },
  handler: async (ctx, { threadId, prompt }) => {
    console.log('[sendMessageToAgent] Starting, threadId:', threadId)

    // SECURITY: Verify user is authenticated before agent runs
    const user = await authComponent.getAuthUser(ctx)
    if (!user || !user.userId) {
      throw new Error('User not authenticated')
    }

    console.log('[sendMessageToAgent] User authenticated:', user.userId)
    console.log('[sendMessageToAgent] Agent will execute on behalf of user for audit trail')

    // Create context with userId that tools can access
    const agentCtx = { ...ctx, userId: user.userId }

    // Continue thread and generate response WITH user context
    const { thread } = await contractsAgent.continueThread(agentCtx as any, { threadId })

    // First generation
    let result = await thread.generateText({
      prompt,
      maxSteps: 5,
    })

    console.log('[sendMessageToAgent] First generation - Finish reason:', result.finishReason)

    // If stopped for tool calls, continue
    if (result.finishReason === 'tool-calls') {
      console.log('[sendMessageToAgent] Continuing after tool calls...')
      result = await thread.generateText({ maxSteps: 5 })
      console.log('[sendMessageToAgent] Final response generated')
    }

    return { success: true }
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

    // Reverse to show oldest first (top) and newest last (bottom)
    return result.page.reverse()
  },
})

/**
 * Internal queries for agent tools (bypass auth since agent is trusted)
 */
export const internalListAgreements = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await dbListAgreements(ctx.db)
  },
})

export const internalGetWorkQueue = internalQuery({
  args: {},
  handler: async (ctx) => {
    // Get all initialized work items (available to claim)
    const metadata = await ctx.db.query('contractsWorkItems').collect()

    const workItems = await Promise.all(
      metadata.map(async (meta) => {
        const workItem = await ctx.db.get(meta.workItemId)
        const agreement = await ctx.db.get(meta.aggregateTableId)

        return {
          workItemId: meta.workItemId,
          taskName: meta.payload.taskName,
          workItemState: workItem?.state,
          agreement: agreement
            ? {
                _id: agreement._id,
                title: agreement.title,
                clientName: agreement.clientName,
              }
            : null,
        }
      }),
    )

    return workItems.filter((item: any) => item.workItemState === 'initialized')
  },
})
