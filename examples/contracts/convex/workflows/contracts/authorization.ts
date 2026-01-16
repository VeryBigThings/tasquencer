/**
 * Contracts workflow role and group constants
 */

export const CONTRACTS_ROLES = {
  ADMIN: 'contracts_admin',
  REVIEWER: 'contracts_reviewer',
  VIEWER: 'contracts_viewer',
} as const

export const CONTRACTS_GROUPS = {
  ALL_STAFF: 'contracts_all_staff',
  ADMIN_TEAM: 'contracts_admin_team',
  REVIEW_TEAM: 'contracts_review_team',
} as const

export type ContractsRole =
  (typeof CONTRACTS_ROLES)[keyof typeof CONTRACTS_ROLES]

export type ContractsGroup =
  (typeof CONTRACTS_GROUPS)[keyof typeof CONTRACTS_GROUPS]
