import { useSuspenseQuery } from '@tanstack/react-query'
import { convexQuery } from '@convex-dev/react-query'
import { api } from '@/convex/_generated/api'

/**
 * Hook to fetch work queue for current user
 *
 * Returns work items the user can claim based on their scopes and groups
 * Already filtered by backend authorization
 * Enriched with agreement context for display
 *
 * Uses Convex reactive queries for realtime updates
 */
export function useContractWorkQueue() {
  const queueQuery = convexQuery(
    api.workflows.contracts.api.workItems.getContractsWorkQueue,
    {},
  )

  const { data } = useSuspenseQuery(queueQuery)

  return data
}

/**
 * Hook to fetch user's claimed tasks
 *
 * Returns work items already claimed by current user
 * Shows "My Tasks" instead of available queue
 */
export function useMyClaimedTasks() {
  const claimedQuery = convexQuery(
    api.workflows.contracts.api.workItems.getMyClaimedTasks,
    {},
  )

  const { data } = useSuspenseQuery(claimedQuery)

  return data ?? []
}
