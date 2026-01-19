import { createFileRoute } from '@tanstack/react-router'
import { Suspense, useState } from 'react'
import { useContractTask } from '@/features/contracts/hooks/useContractTask'
import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/components/card'
import { Button } from '@repo/ui/components/button'
import { Alert, AlertDescription } from '@repo/ui/components/alert'
import { Badge } from '@repo/ui/components/badge'
import { CheckCircle2, XCircle, FileText } from 'lucide-react'
import type { Id } from '@/convex/_generated/dataModel'
import { useNavigate } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/contracts/tasks/apply/$workItemId')({
  component: ApplyProposalsTask,
  params: {
    parse: ({ workItemId }) => ({
      workItemId: workItemId as Id<'tasquencerWorkItems'>,
    }),
  },
})

function ApplyProposalsTask() {
  const { workItemId } = Route.useParams()

  return (
    <div className="container max-w-4xl mx-auto p-6">
      <Suspense fallback={<div>Loading task...</div>}>
        <ApplyProposalsForm workItemId={workItemId} />
      </Suspense>
    </div>
  )
}

function ApplyProposalsForm({ workItemId }: { workItemId: Id<'tasquencerWorkItems'> }) {
  const { agreement, workItemState, startWorkItem, completeWorkItem } =
    useContractTask(workItemId)
  const navigate = useNavigate()

  const [claiming, setClaiming] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [decisions, setDecisions] = useState<Map<string, boolean>>(new Map())

  // Get work item metadata to find version ID
  const workItemMetadata = useQuery(
    api.workflows.contracts.api.workItems.getWorkItemMetadata,
    { workItemId },
  )

  // Debug: Log metadata
  console.log('Work item metadata:', workItemMetadata)
  console.log('Payload:', (workItemMetadata as any)?.payload)

  // Get proposals for the version
  // The versionId should be in the work item metadata payload
  const versionId = (workItemMetadata as any)?.payload?.versionId
  console.log('Version ID for proposals:', versionId)

  const proposals = useQuery(
    api.workflows.contracts.api.proposals.listProposals,
    versionId ? { versionId, status: 'pending' } : 'skip',
  )

  console.log('Proposals loaded:', proposals?.length ?? 0)

  const handleClaim = async () => {
    setClaiming(true)
    setError(null)
    try {
      await startWorkItem({
        workItemId,
        args: { name: 'applyProposals' },
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim task')
    } finally {
      setClaiming(false)
    }
  }

  const handleToggle = (proposalId: string, accept: boolean) => {
    setDecisions(new Map(decisions.set(proposalId, accept)))
  }

  const handleComplete = async () => {
    if (!proposals) return

    setCompleting(true)
    setError(null)
    try {
      const acceptedIds: Id<'reviewProposals'>[] = []
      const rejectedIds: Id<'reviewProposals'>[] = []

      // Group by decision
      proposals.forEach((proposal: any) => {
        const decision = decisions.get(proposal._id)
        if (decision === true) {
          acceptedIds.push(proposal._id)
        } else if (decision === false) {
          rejectedIds.push(proposal._id)
        }
      })

      // Require decisions on all proposals
      if (acceptedIds.length + rejectedIds.length !== proposals.length) {
        setError('Please make a decision on all proposals')
        setCompleting(false)
        return
      }

      await completeWorkItem({
        workItemId,
        args: {
          name: 'applyProposals',
          payload: {
            acceptedProposalIds: acceptedIds,
            rejectedProposalIds: rejectedIds,
            finalStatus: 'approved' as const,
          },
        },
      })

      navigate({ to: '/contracts' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete task')
    } finally {
      setCompleting(false)
    }
  }

  const canClaim = workItemState === 'initialized'
  const canSubmit = workItemState === 'started'

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <FileText className="w-6 h-6" />
          <div>
            <CardTitle>Apply Review Proposals</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {agreement?.title && `For: ${agreement.title}`}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {canClaim && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Review the LLM's proposed changes and accept or reject each one.
            </p>
            <Button onClick={handleClaim} disabled={claiming}>
              {claiming ? 'Claiming...' : 'Claim Task'}
            </Button>
          </div>
        )}

        {canSubmit && (
          <>
            {!proposals || proposals.length === 0 ? (
              <Alert>
                <AlertDescription>
                  No proposals found. This might indicate an issue with the LLM review.
                </AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">
                    Review Proposals ({proposals.length})
                  </h3>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const newDecisions = new Map<string, boolean>()
                        proposals.forEach((p: any) => newDecisions.set(p._id, true))
                        setDecisions(newDecisions)
                      }}
                    >
                      Accept All
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const newDecisions = new Map<string, boolean>()
                        proposals.forEach((p: any) => newDecisions.set(p._id, false))
                        setDecisions(newDecisions)
                      }}
                    >
                      Reject All
                    </Button>
                  </div>
                </div>

                <div className="space-y-4">
                  {proposals.map((proposal: any) => {
                    const decision = decisions.get(proposal._id)
                    return (
                      <div
                        key={proposal._id}
                        className={`border rounded-lg p-4 ${
                          decision === true
                            ? 'border-green-500 bg-green-50 dark:bg-green-950'
                            : decision === false
                              ? 'border-red-500 bg-red-50 dark:bg-red-950'
                              : 'border-border'
                        }`}
                      >
                        <div className="space-y-3">
                          {/* Header with type and section */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline">{proposal.type}</Badge>
                              <span className="font-medium">{proposal.section}</span>
                            </div>
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant={decision === true ? 'default' : 'outline'}
                                onClick={() => handleToggle(proposal._id, true)}
                                className={decision === true ? 'bg-green-600 hover:bg-green-700' : ''}
                              >
                                <CheckCircle2 className="w-4 h-4 mr-1" />
                                Accept
                              </Button>
                              <Button
                                size="sm"
                                variant={decision === false ? 'default' : 'outline'}
                                onClick={() => handleToggle(proposal._id, false)}
                                className={decision === false ? 'bg-red-600 hover:bg-red-700' : ''}
                              >
                                <XCircle className="w-4 h-4 mr-1" />
                                Reject
                              </Button>
                            </div>
                          </div>

                          {/* Side-by-side comparison */}
                          {(proposal.originalText || proposal.proposedText) && (
                            <div className="grid grid-cols-2 gap-4">
                              <div className="text-sm">
                                <div className="font-medium text-muted-foreground mb-2">
                                  Original:
                                </div>
                                <div className="bg-red-50 dark:bg-red-950/30 p-3 rounded border border-red-200 dark:border-red-900 min-h-[80px]">
                                  {proposal.originalText || (
                                    <span className="text-muted-foreground italic">
                                      (No original text - this is an addition)
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="text-sm">
                                <div className="font-medium text-muted-foreground mb-2">
                                  Proposed:
                                </div>
                                <div className="bg-green-50 dark:bg-green-950/30 p-3 rounded border border-green-200 dark:border-green-900 min-h-[80px]">
                                  {proposal.proposedText || (
                                    <span className="text-muted-foreground italic">
                                      (Delete this section)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Rationale */}
                          <div className="text-sm bg-muted/50 p-3 rounded">
                            <span className="font-medium">Rationale:</span> {proposal.rationale}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="flex justify-between items-center pt-4 border-t">
                  <div className="text-sm text-muted-foreground">
                    {Array.from(decisions.values()).filter((d) => d === true).length} accepted,{' '}
                    {Array.from(decisions.values()).filter((d) => d === false).length} rejected
                  </div>
                  <Button onClick={handleComplete} disabled={completing} size="lg">
                    {completing ? 'Completing...' : 'Complete Review'}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {!canClaim && !canSubmit && (
          <p className="text-sm text-muted-foreground">Task is {workItemState}</p>
        )}
      </CardContent>
    </Card>
  )
}
