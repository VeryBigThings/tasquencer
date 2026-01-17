import { createFileRoute } from '@tanstack/react-router'
import { Suspense, useState } from 'react'
import { useContractTask } from '@/features/contracts/hooks/useContractTask'
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/components/card'
import { Button } from '@repo/ui/components/button'
import { Alert, AlertDescription } from '@repo/ui/components/alert'
import { Textarea } from '@repo/ui/components/textarea'
import { Upload } from 'lucide-react'
import type { Id } from '@/convex/_generated/dataModel'
import { useNavigate } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/contracts/tasks/upload/$workItemId')({
  component: UploadClientDraftTask,
  params: {
    parse: ({ workItemId }) => ({
      workItemId: workItemId as Id<'tasquencerWorkItems'>,
    }),
  },
})

function UploadClientDraftTask() {
  const { workItemId } = Route.useParams()

  return (
    <div className="container max-w-3xl mx-auto p-6">
      <Suspense fallback={<div>Loading task...</div>}>
        <UploadClientDraftForm workItemId={workItemId} />
      </Suspense>
    </div>
  )
}

function UploadClientDraftForm({ workItemId }: { workItemId: Id<'tasquencerWorkItems'> }) {
  const { agreement, workItemState, startWorkItem, completeWorkItem } =
    useContractTask(workItemId)
  const navigate = useNavigate()

  const [claiming, setClaiming] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [clientDraftText, setClientDraftText] = useState('')
  const [notes, setNotes] = useState('')

  const handleClaim = async () => {
    setClaiming(true)
    setError(null)
    try {
      await startWorkItem({
        workItemId,
        args: { name: 'uploadClientDraft' },
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim task')
    } finally {
      setClaiming(false)
    }
  }

  const handleComplete = async () => {
    if (!clientDraftText) {
      setError('Please paste or upload the client draft text')
      return
    }

    setCompleting(true)
    setError(null)
    try {
      await completeWorkItem({
        workItemId,
        args: {
          name: 'uploadClientDraft',
          payload: {
            clientDraftStorageId: 'mock-storage-id', // TODO: Implement file upload
            clientDraftText,
            notes: notes || undefined,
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
          <Upload className="w-6 h-6" />
          <div>
            <CardTitle>Upload Client Draft</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {agreement?.title && `For: ${agreement.title} - ${agreement.clientName}`}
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

        {canSubmit && (
          <>
            <div className="space-y-2">
              <label className="text-sm font-medium">Client Draft Text</label>
              <Textarea
                value={clientDraftText}
                onChange={(e) => setClientDraftText(e.target.value)}
                placeholder="Paste the client's agreement text here..."
                className="min-h-[300px] font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Paste the text from the client's draft agreement. The system will review it
                against policy rules in the next step.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Notes (Optional)</label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add any notes about this draft..."
                rows={3}
              />
            </div>
          </>
        )}

        <div className="flex gap-2">
          {canClaim && (
            <Button onClick={handleClaim} disabled={claiming}>
              {claiming ? 'Claiming...' : 'Claim Task'}
            </Button>
          )}

          {canSubmit && (
            <Button onClick={handleComplete} disabled={completing || !clientDraftText}>
              {completing ? 'Submitting...' : 'Upload and Review'}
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
