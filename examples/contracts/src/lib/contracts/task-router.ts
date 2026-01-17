import type { Id } from '@/convex/_generated/dataModel'

/**
 * Task route mapping
 * Maps work item task names to their corresponding route paths
 */
const TASK_ROUTES: Record<string, string> = {
  setupPolicies: '/contracts/tasks/setup/$workItemId',
  uploadClientDraft: '/contracts/tasks/upload/$workItemId',
  applyProposals: '/contracts/tasks/apply/$workItemId',
}

/**
 * Resolve task route from work queue item
 *
 * Returns route configuration for navigation or null if unmapped
 * Follows ER resolveTaskRoute pattern
 */
export function resolveContractTaskRoute(task: {
  workItemId: Id<'tasquencerWorkItems'>
  taskName: string
}) {
  // Try exact match first
  const route = TASK_ROUTES[task.taskName]

  if (!route) {
    console.warn(`No route mapped for task: ${task.taskName}`)
    return null
  }

  return {
    to: route,
    params: { workItemId: task.workItemId },
  }
}
