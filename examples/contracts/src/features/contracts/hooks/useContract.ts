import { useSuspenseQuery } from '@tanstack/react-query'
import { convexQuery } from '@convex-dev/react-query'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'

/**
 * Hook to fetch single contract with complete context
 *
 * Returns:
 * - Agreement data (title, client, status, etc.)
 * - All versions for timeline display
 * - Workflow task states for progress indicators
 *
 * Uses Convex reactive queries for realtime updates
 */
export function useContract(agreementId: Id<'agreements'>) {
  const contractQuery = convexQuery(
    api.workflows.contracts.api.agreements.getAgreement,
    { agreementId },
  )

  const { data } = useSuspenseQuery(contractQuery)

  return data
}
