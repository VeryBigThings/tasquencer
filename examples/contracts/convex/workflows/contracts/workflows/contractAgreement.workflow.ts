import { Builder } from '../../../tasquencer'
import { z } from 'zod'
import { insertAgreement } from '../db'
import { setupPoliciesTask } from '../workItems/setupPolicies.workItem'
import { generateAgreementTask } from '../workItems/generateAgreement.workItem'
import { uploadClientDraftTask } from '../workItems/uploadClientDraft.workItem'
import { runReviewTask } from '../workItems/runReview.workItem'
import { applyProposalsTask } from '../workItems/applyProposals.workItem'

// Workflow initialization actions
const contractAgreementActions = Builder.workflowActions().initialize(
  z.object({
    title: z.string(),
    clientName: z.string(),
    agreementType: z.enum(['msa', 'sow', 'nda', 'other']),
  }),
  async ({ mutationCtx, workflow }, payload) => {
    const workflowId = await workflow.initialize()

    // Create aggregate root (agreement) using domain function
    await insertAgreement(mutationCtx.db, {
      workflowId,
      title: payload.title,
      clientName: payload.clientName,
      agreementType: payload.agreementType,
      status: 'draft',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  },
)

// Build the workflow topology
// REASONING: Sequential flow with LLM tasks as separate steps
// setupPolicies: Admin uploads policies (manual) - AUTO-SKIPS if policies exist
// generateAgreement: LLM creates agreement v1 (system, auto)
// uploadClientDraft: User uploads client's version (manual)
// runReview: LLM analyzes and creates proposals (system, auto)
// applyProposals: User accepts/rejects proposals (manual)
export const contractAgreementWorkflow = Builder.workflow('contractAgreement')
  .withActions(contractAgreementActions)
  .startCondition('start') // Required - exactly one start condition
  .task('setupPolicies', setupPoliciesTask)
  .task('generateAgreement', generateAgreementTask)
  .task('uploadClientDraft', uploadClientDraftTask)
  .task('runReview', runReviewTask)
  .task('applyProposals', applyProposalsTask)
  .endCondition('end') // Required - exactly one end condition
  // Sequential connections (task → task creates implicit conditions)
  .connectCondition('start', (to) => to.task('setupPolicies'))
  .connectTask('setupPolicies', (to) => to.task('generateAgreement'))
  .connectTask('generateAgreement', (to) => to.task('uploadClientDraft'))
  .connectTask('uploadClientDraft', (to) => to.task('runReview'))
  .connectTask('runReview', (to) => to.task('applyProposals'))
  .connectTask('applyProposals', (to) => to.condition('end'))
