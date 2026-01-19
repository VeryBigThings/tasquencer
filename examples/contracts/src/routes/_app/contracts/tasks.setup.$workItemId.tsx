import { createFileRoute } from '@tanstack/react-router'
import { Suspense, useState } from 'react'
import { useContractTask } from '@/features/contracts/hooks/useContractTask'
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/components/card'
import { Button } from '@repo/ui/components/button'
import { Alert, AlertDescription } from '@repo/ui/components/alert'
import { Settings } from 'lucide-react'
import type { Id } from '@/convex/_generated/dataModel'
import { useNavigate } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/contracts/tasks/setup/$workItemId')({
  component: SetupPoliciesTask,
  params: {
    parse: ({ workItemId }) => ({
      workItemId: workItemId as Id<'tasquencerWorkItems'>,
    }),
  },
})

function SetupPoliciesTask() {
  const { workItemId } = Route.useParams()

  return (
    <div className="container max-w-2xl mx-auto p-6">
      <Suspense fallback={<div>Loading task...</div>}>
        <SetupPoliciesForm workItemId={workItemId} />
      </Suspense>
    </div>
  )
}

function SetupPoliciesForm({ workItemId }: { workItemId: Id<'tasquencerWorkItems'> }) {
  const { agreement, workItemState, startWorkItem, completeWorkItem } =
    useContractTask(workItemId)
  const navigate = useNavigate()

  const [claiming, setClaiming] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleClaim = async () => {
    setClaiming(true)
    setError(null)
    try {
      // Start the work item (which just transitions state now)
      await startWorkItem({
        workItemId,
        args: { name: 'setupPolicies' },
      })

      // Separately claim it for the current user
      // TODO: Add proper claim mutation if needed
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim task')
    } finally {
      setClaiming(false)
    }
  }

  const handleComplete = async () => {
    setCompleting(true)
    setError(null)
    try {
      // For MVP, hardcode counts - user uploads via separate policy page
      await completeWorkItem({
        workItemId,
        args: {
          name: 'setupPolicies',
          payload: {
            policiesUploaded: 1,
            examplesUploaded: 0,
          },
        },
      })
      navigate({ to: '/contracts/queue' })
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
          <Settings className="w-6 h-6" />
          <div>
            <CardTitle>Setup Policy Rules</CardTitle>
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

        <div className="prose max-w-none">
          <p>
            Before proceeding, upload at least one policy rule via the{' '}
            <a href="/contracts/policies" className="text-primary underline">
              Policy Management
            </a>{' '}
            page.
          </p>
          <p className="text-sm text-muted-foreground">
            Policy rules guide the LLM when generating and reviewing agreements.
          </p>
        </div>

        <div className="flex gap-2">
          {canClaim && (
            <Button onClick={handleClaim} disabled={claiming}>
              {claiming ? 'Claiming...' : 'Claim Task'}
            </Button>
          )}

          {canSubmit && (
            <Button onClick={handleComplete} disabled={completing}>
              {completing ? 'Completing...' : 'Complete Setup'}
            </Button>
          )}

          {!canClaim && !canSubmit && (
            <p className="text-sm text-muted-foreground">Task is {workItemState}</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
