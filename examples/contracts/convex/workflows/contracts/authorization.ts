/**
 * Contracts workflow role and group constants
 * Re-exported from authSetup for convenience
 */
import { CONTRACTS_ROLES, CONTRACTS_GROUPS } from './authSetup'

export { CONTRACTS_ROLES, CONTRACTS_GROUPS }

export type ContractsRole =
  (typeof CONTRACTS_ROLES)[keyof typeof CONTRACTS_ROLES]

export type ContractsGroup =
  (typeof CONTRACTS_GROUPS)[keyof typeof CONTRACTS_GROUPS]
