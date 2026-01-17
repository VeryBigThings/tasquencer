import { useSuspenseQuery } from '@tanstack/react-query'
import { convexQuery } from '@convex-dev/react-query'
import { useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'

/**
 * Hook to fetch task metadata and provide mutations
 *
 * Returns:
 * - task: Work item metadata (status, claim info, payload)
 * - agreement: Associated agreement context
 * - startWorkItem: Mutation to claim task
 * - completeWorkItem: Mutation to submit completed task
 *
 * Follows ER useErTask pattern for consistency
 */
export function useContractTask(workItemId: Id<'tasquencerWorkItems'>) {
  // Fetch task metadata
  const taskQuery = convexQuery(
    api.workflows.contracts.api.workItems.getWorkItemMetadata,
    { workItemId },
  )

  const { data: taskData } = useSuspenseQuery(taskQuery)

  // Mutations for task lifecycle
  const startWorkItem = useMutation(
    api.workflows.contracts.api.workflow.startWorkItem,
  )

  const completeWorkItem = useMutation(
    api.workflows.contracts.api.workflow.completeWorkItem,
  )

  const failWorkItem = useMutation(
    api.workflows.contracts.api.workflow.failWorkItem,
  )

  const cancelWorkItem = useMutation(
    api.workflows.contracts.api.workflow.cancelWorkItem,
  )

  return {
    task: taskData,
    agreement: taskData?.agreement,
    workItemState: taskData?.workItemState,
    startWorkItem,
    completeWorkItem,
    failWorkItem,
    cancelWorkItem,
  }
}
