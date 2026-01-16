import type { MutationCtx } from '../../../_generated/server'
import type { Id, Doc } from '../../../_generated/dataModel'

/**
 * Initializes typed contracts work item metadata using scope-based authorization.
 * This provides full type safety with discriminated union payloads.
 *
 * @param mutationCtx - The mutation context
 * @param workItemId - The ID of the work item to initialize metadata for
 * @param config - Configuration object containing scope, optional group, agreement ID, and typed payload
 */
export async function initializeContractsWorkItemAuth(
  mutationCtx: MutationCtx,
  workItemId: Id<'tasquencerWorkItems'>,
  config: {
    scope: string
    groupId?: string
    agreementId: Id<'agreements'>
    payload: Doc<'contractsWorkItems'>['payload']
  },
): Promise<Id<'contractsWorkItems'>> {
  return await mutationCtx.db.insert('contractsWorkItems', {
    workItemId,
    workflowName: 'contractAgreement',
    offer: {
      type: 'human' as const,
      requiredScope: config.scope,
      ...(config.groupId !== undefined && { requiredGroupId: config.groupId }),
    } as any,
    aggregateTableId: config.agreementId,
    payload: config.payload,
  })
}
