import { openai } from '@ai-sdk/openai'
import { anthropic } from '@ai-sdk/anthropic'

/**
 * LLM Provider Configuration
 * Uses Vercel AI SDK for clean LLM integration
 *
 * Supports both OpenAI and Anthropic (Claude)
 */

export const LLM_PROVIDERS = {
  openai: {
    model: 'gpt-4o',
    temperature: 0.7,
  },
  anthropic: {
    // Using Claude Sonnet 4.5 (most capable Claude model)
    // Use 'claude-sonnet-4-5' for auto-updating alias
    // Or version-specific: 'claude-sonnet-4-5-20250929'
    model: 'claude-sonnet-4-5',
    temperature: 0.7,
    maxTokens: 8192,
  },
} as const

export type LlmProvider = keyof typeof LLM_PROVIDERS

/**
 * Get the configured LLM provider from environment
 * Defaults to 'anthropic' if not specified
 *
 * Set via: npx convex env set LLM_PROVIDER anthropic
 */
export function getConfiguredProvider(): LlmProvider {
  const provider = process.env.LLM_PROVIDER?.toLowerCase()

  if (provider === 'openai' || provider === 'anthropic') {
    return provider
  }

  // Default to Anthropic
  return 'anthropic'
}

/**
 * Get configured language model for the specified provider
 * Uses Vercel AI SDK (@ai-sdk/openai, @ai-sdk/anthropic)
 *
 * If no provider specified, uses the one from environment (LLM_PROVIDER)
 */
export function getLanguageModel(provider?: LlmProvider) {
  const actualProvider = provider ?? getConfiguredProvider()

  if (actualProvider === 'openai') {
    const config = LLM_PROVIDERS.openai
    return openai(config.model)
  }

  if (actualProvider === 'anthropic') {
    const config = LLM_PROVIDERS.anthropic
    // Anthropic SDK doesn't take options in constructor, configure via generateText params
    return anthropic(config.model)
  }

  throw new Error(`Unsupported LLM provider: ${actualProvider}`)
}

/**
 * Get model configuration for the specified provider
 */
export function getModelConfig(provider?: LlmProvider) {
  const actualProvider = provider ?? getConfiguredProvider()
  return LLM_PROVIDERS[actualProvider]
}
