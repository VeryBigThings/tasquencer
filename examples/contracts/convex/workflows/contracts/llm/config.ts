import { openai } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'

/**
 * LLM Provider Configuration
 * Uses Vercel AI SDK for clean LLM integration
 */

export const LLM_PROVIDERS = {
  openai: {
    model: 'gpt-4o',
    temperature: 0.7,
  },
} as const

export type LlmProvider = keyof typeof LLM_PROVIDERS

/**
 * Get configured language model for the specified provider
 * Uses Vercel AI SDK (@ai-sdk/openai)
 */
export function getLanguageModel(
  provider: LlmProvider = 'openai',
): LanguageModel {
  if (provider === 'openai') {
    const config = LLM_PROVIDERS.openai
    return openai.chat(config.model)
  }

  throw new Error(`Unsupported LLM provider: ${provider}`)
}

/**
 * Get model configuration for the specified provider
 */
export function getModelConfig(provider: LlmProvider = 'openai') {
  return LLM_PROVIDERS[provider]
}
