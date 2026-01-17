import type { Doc } from '@/convex/_generated/dataModel'

/**
 * Scope sections for work queue grouping
 * Maps authorization scopes to display labels
 */
export const CONTRACT_SCOPE_SECTIONS = [
  { scope: 'contracts:admin:write', label: 'Admin Tasks' },
  { scope: 'contracts:review:write', label: 'Review Tasks' },
] as const

/**
 * Human-readable labels for agreement types
 */
export const AGREEMENT_TYPE_LABELS: Record<
  Doc<'agreements'>['agreementType'],
  string
> = {
  msa: 'Master Service Agreement',
  sow: 'Statement of Work',
  nda: 'Non-Disclosure Agreement',
  other: 'Other Agreement',
}

/**
 * Status badge variant mapping
 * Maps agreement status to valid Badge component variants
 */
export const STATUS_BADGE_VARIANTS: Record<
  Doc<'agreements'>['status'],
  'default' | 'secondary' | 'destructive' | 'outline'
> = {
  draft: 'outline',
  generating: 'secondary',
  pending_review: 'secondary',
  in_review: 'secondary',
  approved: 'default',
  rejected: 'destructive',
}

/**
 * Human-readable status labels
 */
export const STATUS_LABELS: Record<Doc<'agreements'>['status'], string> = {
  draft: 'Draft',
  generating: 'Generating...',
  pending_review: 'Pending Review',
  in_review: 'In Review',
  approved: 'Approved',
  rejected: 'Rejected',
}

/**
 * Priority display configuration
 */
export const PRIORITY_CONFIG = {
  urgent: { label: 'Urgent', variant: 'destructive' as const },
  routine: { label: 'Routine', variant: 'outline' as const },
} as const
