import { Agent, createTool, listMessages, saveMessage } from '@convex-dev/agent'
import { anthropic } from '@ai-sdk/anthropic'
import { components, api, internal } from '../../_generated/api'
import { action, query, mutation, internalQuery, internalAction } from '../../_generated/server'
import { v } from 'convex/values'
import { z } from 'zod'
import { authComponent } from '../../auth'
import { listAgreements as dbListAgreements } from './db'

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
// Note: Tools run in action context, use runQuery/runMutation with internal APIs
const listAgreements = createTool({
  args: z.object({}),
  description: 'List all agreements in the system with their status',
  handler: async (ctx) => {
    // Call internal query that bypasses auth (agent is trusted)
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

const uploadClientDraft = createTool({
  args: z.object({
    workItemId: z.string(),
    clientDraftText: z.string(),
  }),
  description:
    'Upload the client\'s draft agreement text and complete the "Upload Client Draft" task. This triggers automatic LLM review and proposal generation.',
  handler: async (ctx, { workItemId, clientDraftText }) => {
    await ctx.runMutation(api.workflows.contracts.api.workflow.completeWorkItem, {
      workItemId: workItemId as any,
      args: {
        name: 'uploadClientDraft' as any,
        payload: {
          clientDraftStorageId: 'text-only' as any,
          clientDraftText,
        },
      } as any,
    })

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
 * Send a message to the agent (asynchronous pattern - recommended by Convex)
 * This mutation saves the user message and schedules agent response generation
 */
export const sendMessageToAgent = mutation({
  args: {
    threadId: v.string(),
    prompt: v.string(),
  },
  handler: async (ctx, { threadId, prompt }) => {
    console.log('[sendMessageToAgent] Starting, threadId:', threadId)

    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user || !user.userId) {
      throw new Error('User not authenticated')
    }

    console.log('[sendMessageToAgent] User authenticated:', user.userId)

    // Save user message
    const { messageId } = await saveMessage(ctx, components.agent, {
      threadId,
      message: {
        role: 'user',
        content: prompt,
      },
    })

    console.log('[sendMessageToAgent] User message saved, messageId:', messageId)

    // Schedule async agent response generation with user context
    console.log('[sendMessageToAgent] Scheduling agent response...')

    await ctx.scheduler.runAfter(
      0,
      (internal as any).workflows.contracts.agent.generateAgentResponse,
      {
        threadId,
        promptMessageId: messageId,
        userId: user.userId, // Pass userId so tools can authenticate
      },
    )

    console.log('[sendMessageToAgent] Agent response scheduled successfully')

    return { messageId }
  },
})

/**
 * Generate agent response asynchronously (internal action)
 * Uses agent.asTextAction() pattern from Convex docs
 * This will handle tool calls and generate final response automatically
 */
export const generateAgentResponse = internalAction({
  args: {
    threadId: v.string(),
    promptMessageId: v.string(),
    userId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    console.log('[generateAgentResponse] Starting, threadId:', args.threadId)
    console.log('[generateAgentResponse] PromptMessageId:', args.promptMessageId)

    try {
      const { thread } = await contractsAgent.continueThread(ctx, { threadId: args.threadId })

      // First generation - agent decides to call tools
      let result = await thread.generateText({
        promptMessageId: args.promptMessageId,
        maxSteps: 5,
      })

      console.log('[generateAgentResponse] First generation - Steps:', result.steps?.length || 0)
      console.log('[generateAgentResponse] Finish reason:', result.finishReason)

      // If agent stopped to call tools, continue to get final response
      if (result.finishReason === 'tool-calls') {
        console.log('[generateAgentResponse] Tool calls made, continuing for final response...')

        // Continue generation - agent will see tool results and generate final response
        result = await thread.generateText({
          maxSteps: 5,
        })

        console.log('[generateAgentResponse] Second generation - Steps:', result.steps?.length || 0)
        console.log('[generateAgentResponse] Finish reason:', result.finishReason)
        console.log('[generateAgentResponse] Final text length:', result.text?.length || 0)
      } else {
        console.log('[generateAgentResponse] Final text length:', result.text?.length || 0)
      }

      // Don't return the result - it's too complex for Convex serialization
      // Messages are already saved to DB by the agent
      return null
    } catch (error) {
      console.error('[generateAgentResponse] ERROR:', error)
      console.error('[generateAgentResponse] Error details:', {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })
      throw error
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
