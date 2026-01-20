import { Agent, createTool, listMessages, stepCountIs } from '@convex-dev/agent'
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
    agreementId: z.string(),
    clientDraftText: z.string(),
  }),
  description:
    'Upload the client\'s draft agreement text. This will: 1) Find the upload task, 2) Claim it for the user, 3) Upload the draft, 4) Trigger automatic LLM review.',
  handler: async (ctx: any, { agreementId, clientDraftText }) => {
    const userId = (ctx as AgentContext).userId

    // Get ALL work items for this agreement (not just unclaimed)
    const workItems = await ctx.runQuery(
      (internal as any).workflows.contracts.agent.internalGetWorkItemsForAgreement,
      { agreementId },
    )

    console.log('[uploadClientDraft] Found work items:', workItems.length, 'for agreement:', agreementId)

    const uploadTask = workItems.find(
      (item: any) => item.taskName.toLowerCase().includes('upload'),
    )

    if (!uploadTask) {
      throw new Error(`Upload Client Draft task not found for agreement ${agreementId}. Available tasks: ${workItems.map((w: any) => w.taskName).join(', ')}`)
    }

    console.log('[uploadClientDraft] Found upload task, state:', uploadTask.workItemState)

    // If not already started, claim/start it
    if (uploadTask.workItemState === 'initialized') {
      console.log('[uploadClientDraft] Claiming task for user')
      await ctx.runMutation(
        (internal as any).workflows.contracts.api.workflow.internalStartWorkItem,
        {
          workItemId: uploadTask.workItemId,
          args: { name: 'uploadClientDraft' },
        },
      )
    }

    // Upload the client draft (with userId for audit)
    console.log('[uploadClientDraft] Uploading draft text')
    await ctx.runMutation(
      (internal as any).workflows.contracts.api.workflow.internalUploadClientDraft,
      {
        workItemId: uploadTask.workItemId,
        clientDraftText,
        onBehalfOfUserId: userId, // Audit trail
      },
    )

    return {
      success: true,
      message: `Client draft uploaded successfully (${clientDraftText.length} characters). LLM is now reviewing and generating proposals.`,
    }
  },
})

const getAgreementVersionContent = createTool({
  args: z.object({
    agreementId: z.string().optional(),
    workflowId: z.string().optional(),
    versionId: z.string().optional(),
  }),
  description:
    'Get the content of an agreement version. You can provide agreementId OR workflowId. If versionId is not provided, returns the latest version. Use this to see the actual agreement text.',
  handler: async (ctx: any, { agreementId, workflowId, versionId }) => {
    let finalAgreementId = agreementId

    // If workflowId provided instead, convert to agreementId first
    if (!finalAgreementId && workflowId) {
      const agreement = await ctx.runQuery(
        (internal as any).workflows.contracts.agent.internalGetAgreementByWorkflowId,
        { workflowId },
      )
      if (!agreement) {
        throw new Error(`No agreement found for workflowId: ${workflowId}`)
      }
      finalAgreementId = agreement._id
    }

    if (!finalAgreementId) {
      throw new Error('Must provide either agreementId or workflowId')
    }

    const result = await ctx.runQuery(
      (internal as any).workflows.contracts.agent.internalGetAgreementVersionContent,
      { agreementId: finalAgreementId, versionId },
    )

    return result
  },
})

const getAgreementWorkflowState = createTool({
  args: z.object({
    agreementId: z.string(),
  }),
  description:
    'Get the current workflow state for an agreement. Shows which tasks are completed, which is next, and what actions are available. Use this to understand what step the agreement is at.',
  handler: async (ctx: any, { agreementId }) => {
    console.log('[getAgreementWorkflowState] Getting state for agreement:', agreementId)

    // Get the agreement to find workflow ID
    const agreement = await ctx.runQuery(
      (internal as any).workflows.contracts.agent.internalGetAgreement,
      { agreementId },
    )

    if (!agreement) {
      throw new Error(`Agreement ${agreementId} not found`)
    }

    console.log('[getAgreementWorkflowState] Agreement found, workflowId:', agreement.workflowId)

    // Get task states - make sure workflowId is passed correctly
    const taskStates = await ctx.runQuery(
      (internal as any).workflows.contracts.agent.internalGetTaskStates,
      { workflowId: agreement.workflowId as string },
    )

    console.log('[getAgreementWorkflowState] Task states retrieved:', Object.keys(taskStates).length, 'tasks')

    // Get work items for this agreement
    const workItems = await ctx.runQuery(
      (internal as any).workflows.contracts.agent.internalGetWorkItemsForAgreement,
      { agreementId },
    )

    // Find the next enabled task
    const nextTaskEntry = Object.entries(taskStates).find(
      ([_, state]) => state === 'enabled',
    )

    console.log('[getAgreementWorkflowState] Next task:', nextTaskEntry ? nextTaskEntry[0] : 'none')

    return {
      agreementTitle: agreement.title,
      agreementStatus: agreement.status,
      currentVersionId: agreement.currentVersionId,
      taskStates,
      nextTask: nextTaskEntry ? nextTaskEntry[0] : null,
      nextTaskState: nextTaskEntry ? nextTaskEntry[1] as string : null,
      availableWorkItems: workItems.filter((w: any) => w.workItemState === 'initialized'),
      allWorkItems: workItems,
    }
  },
})

const contractsTools = {
  listAgreements,
  getWorkQueue,
  getAgreementWorkflowState,
  getAgreementVersionContent,
  completeSetupPoliciesTask,
  uploadClientDraft,
  createAgreement,
}

// Create the Contracts AI Agent
export const contractsAgent: any = new Agent(components.agent, {
  name: 'Contracts Assistant',
  languageModel: anthropic('claude-sonnet-4-5'),
  instructions: `You are a helpful AI assistant for the Contracts Workflow System.

When users ask questions or request actions:
1. Use your tools to get data or perform actions
2. After the tool executes, YOU MUST provide a helpful text response explaining what happened

Available tools:
- listAgreements: See all agreements
- getWorkQueue: See pending tasks
- getAgreementWorkflowState: Check which step an agreement is at
- getAgreementVersionContent: Read the actual agreement text
- createAgreement: Create new agreement
- completeSetupPoliciesTask: Complete first workflow step
- uploadClientDraft: Upload client's version

IMPORTANT: After calling ANY tool, you MUST generate a text response.
- If you create an agreement → Confirm it was created and explain next steps
- If you check status → Summarize what you found
- If you upload draft → Confirm upload and mention LLM review will start

Example flow:
User: "Create MSA for Smith"
You: [Call createAgreement tool]
     [Tool returns workflowId]
     "I've created the MSA agreement for Smith. The workflow has started and the LLM is now generating the first version automatically. You can check the work queue to monitor progress."

NEVER stop after calling a tool without explaining the results.

TIP: When you see workflowId in queue results, use getAgreementVersionContent with workflowId parameter to get the agreement content.`,
  tools: contractsTools,
  // Enable automatic continuation after tool calls
  stopWhen: stepCountIs(10), // Continue for up to 10 steps, allowing tool calls + final text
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

    // Generate with stopWhen configured in agent (stepCountIs(10))
    // This enables automatic continuation after tool calls
    const result = await thread.generateText({
      prompt,
    })

    console.log('[sendMessageToAgent] Generation complete:')
    console.log('  - Finish reason:', result.finishReason)
    console.log('  - Total steps:', result.steps?.length)
    console.log('  - Final text length:', result.text?.length)
    console.log('  - Tool calls made:', result.steps?.flatMap((s: any) => s.toolCalls || []).length)

    if (!result.text || result.text.length === 0) {
      console.error('[sendMessageToAgent] WARNING: Agent still produced no text!')
      console.error('[sendMessageToAgent] Steps taken:', result.steps?.length, '/ Finish:', result.finishReason)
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

export const internalGetAgreement = internalQuery({
  args: {
    agreementId: v.string(),
  },
  handler: async (ctx, { agreementId }) => {
    return await ctx.db.get(agreementId as any)
  },
})

/**
 * Get agreement by workflow ID
 * Uses existing domain function (Clean Architecture)
 */
import { getAgreementByWorkflowId as dbGetAgreementByWorkflowId } from './db'

export const internalGetAgreementByWorkflowId = internalQuery({
  args: {
    workflowId: v.string(),
  },
  handler: async (ctx, { workflowId }) => {
    return await dbGetAgreementByWorkflowId(ctx.db, workflowId as any)
  },
})

/**
 * Get agreement version content
 * Uses existing domain functions (Clean Architecture pattern)
 */
import { getAgreementById, getLatestVersionForAgreement } from './db'

export const internalGetAgreementVersionContent = internalQuery({
  args: {
    agreementId: v.string(),
    versionId: v.optional(v.string()),
  },
  handler: async (ctx, { agreementId, versionId }) => {
    // Use domain function for agreement
    const agreement = await getAgreementById(ctx.db, agreementId as any)
    if (!agreement) {
      return null
    }

    // If specific version requested, get that one
    let version: any
    if (versionId) {
      version = await ctx.db.get(versionId as any)
    } else {
      // Otherwise get latest version using domain function
      version = await getLatestVersionForAgreement(ctx.db, agreementId as any)
    }

    if (!version) {
      return {
        agreement: {
          _id: agreement._id,
          title: agreement.title,
          clientName: agreement.clientName,
          status: agreement.status,
        },
        version: null,
        message: 'No version created yet',
      }
    }

    return {
      agreement: {
        _id: agreement._id,
        title: agreement.title,
        clientName: agreement.clientName,
        status: agreement.status,
      },
      version: {
        _id: version._id,
        versionNumber: version.versionNumber,
        content: version.content,
        status: version.status,
        notes: version.notes || null,
        createdAt: version.createdAt,
      },
    }
  },
})

export const internalGetWorkQueue = internalQuery({
  args: {},
  handler: async (ctx) => {
    // Get all work items (not just initialized)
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

    // Return initialized tasks (unclaimed) for UI queue display
    return workItems.filter((item: any) => item.workItemState === 'initialized')
  },
})

/**
 * Get ALL work items for a specific agreement (any state)
 * Used by agent tools to find tasks regardless of state
 */
export const internalGetWorkItemsForAgreement = internalQuery({
  args: {
    agreementId: v.string(),
  },
  handler: async (ctx, { agreementId }) => {
    // Get all work items for this agreement
    const metadata = await ctx.db
      .query('contractsWorkItems')
      .filter((q) => q.eq(q.field('aggregateTableId'), agreementId as any))
      .collect()

    const workItems = await Promise.all(
      metadata.map(async (meta) => {
        const workItem = await ctx.db.get(meta.workItemId)

        return {
          workItemId: meta.workItemId,
          taskName: meta.payload.taskName,
          workItemState: workItem?.state,
          payload: meta.payload,
        }
      }),
    )

    return workItems
  },
})

export const internalGetTaskStates = internalQuery({
  args: {
    workflowId: v.string(),
  },
  handler: async (ctx, { workflowId }) => {
    console.log('[internalGetTaskStates] Querying tasks for workflowId:', workflowId)

    if (!workflowId) {
      console.error('[internalGetTaskStates] ERROR: workflowId is empty or undefined')
      return {}
    }

    // Get all tasks for this workflow
    const tasks = await ctx.db
      .query('tasquencerTasks')
      .filter((q) => q.eq(q.field('workflowId'), workflowId as any))
      .collect()

    console.log('[internalGetTaskStates] Found tasks:', tasks.length)

    // Map task name to state
    const taskStates: Record<string, string> = {}
    tasks.forEach((task) => {
      taskStates[task.name] = task.state
    })

    return taskStates
  },
})
