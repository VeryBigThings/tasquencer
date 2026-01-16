import { z } from 'zod'

/**
 * Zod schemas for LLM structured outputs
 * Used with AI SDK's Output.object() for type-safe generation
 */

// Schema for individual review proposals
export const reviewProposalSchema = z.object({
  type: z.enum(['addition', 'deletion', 'modification']).describe(
    'Type of change: addition (new clause), deletion (remove clause), or modification (change existing clause)',
  ),
  section: z
    .string()
    .min(1)
    .describe('Section identifier or heading where the change applies'),
  originalText: z
    .string()
    .optional()
    .describe(
      'Exact text to remove or change (required for modifications and deletions, omit for additions)',
    ),
  proposedText: z
    .string()
    .optional()
    .describe(
      'New text to add or replacement text (required for additions and modifications, omit for deletions)',
    ),
  rationale: z
    .string()
    .min(1)
    .describe(
      'One-sentence explanation of why this change is needed, referencing the specific policy requirement',
    ),
})

// Schema for the complete review response
export const reviewResponseSchema = z.object({
  proposals: z
    .array(reviewProposalSchema)
    .describe(
      'Array of all material changes needed to make the agreement compliant with policies',
    ),
})

export type ReviewProposal = z.infer<typeof reviewProposalSchema>
export type ReviewResponse = z.infer<typeof reviewResponseSchema>

/**
 * Validate generated agreement text
 * For generateText(), we validate it's non-empty and reasonable length
 */
export function validateGeneratedAgreement(text: string): string {
  if (!text || text.trim().length === 0) {
    throw new Error('Generated agreement is empty')
  }

  if (text.trim().length < 100) {
    throw new Error('Generated agreement is too short (minimum 100 characters)')
  }

  return text.trim()
}
