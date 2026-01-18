import { internalAction } from '../../_generated/server'
import { internal } from '../../_generated/api'
import { v } from 'convex/values'
import { generateText } from 'ai'
import { getLanguageModel } from './llm/config'
import {
  GENERATE_AGREEMENT_SYSTEM_PROMPT,
  REVIEW_AGREEMENT_SYSTEM_PROMPT,
  buildGeneratePrompt,
  buildReviewPrompt,
} from './llm/prompts'
import { validateGeneratedAgreement, reviewResponseSchema } from './llm/parser'

/**
 * Generate agreement content using LLM
 * Called from generateAgreement work item activity
 */
export const generateAgreementContent = internalAction({
  args: {
    agreementId: v.id('agreements'),
    workItemId: v.id('tasquencerWorkItems'),
    agreementType: v.string(),
    clientName: v.string(),
    title: v.string(),
    policyTexts: v.array(v.string()),
    exampleTexts: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    console.log('[generateAgreementContent] Starting LLM generation for:', args.title)
    console.log('[generateAgreementContent] Policies:', args.policyTexts.length, 'Examples:', args.exampleTexts.length)

    try {
      // Get language model (uses configured provider from env)
      const model = getLanguageModel() as any
      console.log('[generateAgreementContent] Using LLM provider:', process.env.LLM_PROVIDER || 'anthropic (default)')

      // Build prompt
      const userPrompt = buildGeneratePrompt({
        agreementType: args.agreementType,
        clientName: args.clientName,
        title: args.title,
        policyTexts: args.policyTexts,
        exampleTexts: args.exampleTexts,
      })

      // Generate agreement text (plain text output)
      const result = await generateText({
        model: model,
        system: GENERATE_AGREEMENT_SYSTEM_PROMPT,
        prompt: userPrompt,
      })

      // Validate generated text
      const agreementText = validateGeneratedAgreement(result.text)
      console.log('[generateAgreementContent] Generated text length:', agreementText.length)

      // Store result and complete work item via callback mutation
      // REASONING: Actions can't directly modify DB, must call mutations
      await ctx.runMutation(
        internal.workflows.contracts.api.llm.storeGeneratedAgreement,
        {
          agreementId: args.agreementId,
          workItemId: args.workItemId,
          generatedContent: agreementText,
        },
      )

      console.log('[generateAgreementContent] ✓ Generation complete and stored')
    } catch (error) {
      console.error('[generateAgreementContent] ERROR:', error)
      console.error('[generateAgreementContent] Error details:', {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        name: error instanceof Error ? error.name : undefined,
      })

      // Handle error and fail work item via callback mutation
      // REASONING: Even errors must be handled in mutations for atomicity
      await ctx.runMutation(
        internal.workflows.contracts.api.llm.handleGenerationError,
        {
          agreementId: args.agreementId,
          workItemId: args.workItemId,
          error: error instanceof Error ? error.message : String(error),
        },
      )
    }
  },
})

/**
 * Review client draft and generate change proposals using LLM
 * Called from reviewClientDraft work item activity
 */
export const reviewClientDraft = internalAction({
  args: {
    versionId: v.id('agreementVersions'),
    workItemId: v.id('tasquencerWorkItems'),
    clientDraftText: v.string(),
    policyTexts: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    console.log('[reviewClientDraft] Starting LLM review for version:', args.versionId)
    console.log('[reviewClientDraft] Client draft text length:', args.clientDraftText.length)
    console.log('[reviewClientDraft] Policies for review:', args.policyTexts.length)

    try {
      // Get language model (uses configured provider from env)
      const model = getLanguageModel()
      console.log('[reviewClientDraft] Using LLM provider:', process.env.LLM_PROVIDER || 'anthropic (default)')

      // Build prompt
      const userPrompt = buildReviewPrompt({
        clientDraft: args.clientDraftText,
        policyTexts: args.policyTexts,
      })

      console.log('[reviewClientDraft] Calling LLM for review...')

      // Generate review response
      // NOTE: Using plain text generation and JSON parsing
      // REASONING: AI SDK Output.object() requires newer version
      // For production, consider upgrading AI SDK or using response_format in OpenAI
      const result = await generateText({
        model: model as any,
        system: REVIEW_AGREEMENT_SYSTEM_PROMPT,
        prompt: userPrompt,
      })

      console.log('[reviewClientDraft] LLM response received, length:', result.text.length)

      // Parse JSON response into structured proposals
      // REASONING: LLM returns JSON string, we validate with Zod schema
      console.log('[reviewClientDraft] Parsing JSON response...')

      // Strip markdown code fences if present (LLMs often wrap JSON in ```json ... ```)
      let jsonText = result.text.trim()
      if (jsonText.startsWith('```')) {
        // Remove opening fence (```json or ```)
        jsonText = jsonText.replace(/^```[a-z]*\n/, '')
        // Remove closing fence
        jsonText = jsonText.replace(/\n```$/, '')
      }

      console.log('[reviewClientDraft] Cleaned JSON text, length:', jsonText.length)

      const parsedResponse = JSON.parse(jsonText)
      const reviewResponse = reviewResponseSchema.parse(parsedResponse)

      console.log('[reviewClientDraft] Validation successful, proposals:', reviewResponse.proposals.length)

      // Store proposals via callback mutation
      // REASONING: Actions can't modify DB directly, must call mutations
      await ctx.runMutation(
        internal.workflows.contracts.api.llm.storeReviewProposals,
        {
          versionId: args.versionId,
          workItemId: args.workItemId,
          proposals: reviewResponse.proposals,
        },
      )

      console.log('[reviewClientDraft] ✓ Review complete and proposals stored')
    } catch (error) {
      console.error('[reviewClientDraft] ERROR:', error)
      console.error('[reviewClientDraft] Error details:', {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        name: error instanceof Error ? error.name : undefined,
      })

      // Handle error and fail work item via callback mutation
      // REASONING: Handles both LLM errors and parsing errors
      await ctx.runMutation(
        internal.workflows.contracts.api.llm.handleReviewError,
        {
          versionId: args.versionId,
          workItemId: args.workItemId,
          error: error instanceof Error ? error.message : String(error),
        },
      )
    }
  },
})
