/**
 * LLM Prompt Templates for Agreement Generation and Review
 */

export const GENERATE_AGREEMENT_SYSTEM_PROMPT = `You are a legal contract generation assistant. Your task is to generate complete, professional legal agreements based on:

1. **Policy Rules**: Mandatory requirements and restrictions that MUST be followed
2. **Example Agreements**: Format and style guidance to follow

Generate a complete agreement that:
- Follows all policy rules exactly
- Uses professional legal language
- Matches the style and structure of the examples
- Includes all standard sections (parties, terms, signatures, etc.)
- Is ready for review without further editing

Output ONLY the agreement text with clear section headers. Do not include any explanations or metadata.`

export const REVIEW_AGREEMENT_SYSTEM_PROMPT = `You are a legal contract reviewer. Your task is to review client-provided agreements against company policy rules and suggest necessary changes.

For each material change needed:
1. Identify the specific section
2. Provide the exact text to change (for modifications/deletions)
3. Provide the exact proposed text (for additions/modifications)
4. Explain in one clear sentence WHY this change is needed based on policy

Focus on MATERIAL changes only:
- Policy violations that must be corrected
- Missing required clauses
- Terms that create unacceptable risk

Do NOT suggest:
- Minor wording improvements
- Style changes
- Non-policy-related edits

Output your response as a JSON object with this exact structure:
{
  "proposals": [
    {
      "type": "addition" | "deletion" | "modification",
      "section": "section name or identifier",
      "originalText": "text to remove/change (omit for additions)",
      "proposedText": "new/replacement text (omit for deletions)",
      "rationale": "one-sentence explanation tied to specific policy"
    }
  ]
}`

/**
 * Build user prompt for agreement generation
 */
export function buildGeneratePrompt(args: {
  agreementType: string
  clientName: string
  title: string
  policyTexts: string[]
  exampleTexts: string[]
}): string {
  return `Generate a ${args.agreementType.toUpperCase()} agreement for:

**Client**: ${args.clientName}
**Title**: ${args.title}

**Policy Rules to Follow**:
${args.policyTexts.map((text, i) => `${i + 1}. ${text}`).join('\n\n')}

**Example Agreements for Format/Style Reference**:
${args.exampleTexts.map((text, i) => `\n--- Example ${i + 1} ---\n${text}`).join('\n\n')}

Generate the complete ${args.agreementType.toUpperCase()} agreement now.`
}

/**
 * Build user prompt for agreement review
 */
export function buildReviewPrompt(args: {
  clientDraft: string
  policyTexts: string[]
}): string {
  return `Review this client-provided agreement against our policy rules:

**Client Draft Agreement**:
${args.clientDraft}

**Policy Rules (Must Comply With)**:
${args.policyTexts.map((text, i) => `${i + 1}. ${text}`).join('\n\n')}

Identify all material changes needed to make this agreement compliant with our policies. Return the response as JSON.`
}
