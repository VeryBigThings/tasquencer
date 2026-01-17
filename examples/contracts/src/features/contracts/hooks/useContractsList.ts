import { useSuspenseQuery } from '@tanstack/react-query'
import { convexQuery } from '@convex-dev/react-query'
import { api } from '@/convex/_generated/api'
import type { Doc } from '@/convex/_generated/dataModel'

/**
 * Hook to fetch all contracts for list view
 *
 * Returns all agreements with optional filtering by status and client name
 * Uses Convex reactive queries for realtime updates
 */
export function useContractsList(filters?: {
  status?: Doc<'agreements'>['status']
  clientName?: string
}) {
  const listQuery = convexQuery(
    api.workflows.contracts.api.agreements.listAllAgreements,
    filters ?? {},
  )

  const { data } = useSuspenseQuery(listQuery)

  return data
}
