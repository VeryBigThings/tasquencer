import { createFileRoute, Link } from '@tanstack/react-router'
import { Suspense, useState } from 'react'
import { useContract } from '@/features/contracts/hooks/useContract'
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/components/card'
import { Badge } from '@repo/ui/components/badge'
import { Button } from '@repo/ui/components/button'
import { STATUS_BADGE_VARIANTS, STATUS_LABELS, AGREEMENT_TYPE_LABELS } from '@/features/contracts/constants'
import { Textarea } from '@repo/ui/components/textarea'
import { ArrowLeft, FileText } from 'lucide-react'
import type { Id } from '@/convex/_generated/dataModel'
import { api } from '@/convex/_generated/api'

export const Route = createFileRoute('/_app/contracts/$agreementId')({
  component: AgreementDetailPage,
  params: {
    parse: ({ agreementId }) => ({
      agreementId: agreementId as Id<'agreements'>,
    }),
  },
  loader: async ({ context }) => {
    // Fetch workflow structure for visualization
    const workflowStructure = await context.convexClient.query(
      api.workflows.metadata.getWorkflowStructure,
      { workflow: { name: 'contractAgreement', version: 'v1' } },
    )

    return {
      crumb: 'Agreement Details',
      headerRight: {
        type: 'workflowStructure',
        data: workflowStructure,
      },
    }
  },
})

function AgreementDetailPage() {
  const { agreementId } = Route.useParams()

  return (
    <div className="container mx-auto p-6">
      <Link to="/contracts">
        <Button variant="ghost" size="sm" className="mb-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Agreements
        </Button>
      </Link>

      <Suspense fallback={<div>Loading agreement...</div>}>
        <AgreementDetail agreementId={agreementId} />
      </Suspense>
    </div>
  )
}

function AgreementDetail({ agreementId }: { agreementId: Id<'agreements'> }) {
  const contractData = useContract(agreementId)
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)

  if (!contractData || !contractData.agreement) {
    return <div>Agreement not found</div>
  }

  const { agreement, versions, taskStates } = contractData

  // Use selected version or default to current version
  const displayVersion =
    versions.find((v: any) => v._id === selectedVersionId) ||
    versions.find((v: any) => v._id === agreement.currentVersionId) ||
    versions[0]

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Main content */}
      <div className="lg:col-span-2 space-y-6">
        {/* Agreement header */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div>
                <CardTitle className="text-2xl">{agreement.title}</CardTitle>
                <p className="text-muted-foreground mt-1">
                  {agreement.clientName} •{' '}
                  {AGREEMENT_TYPE_LABELS[agreement.agreementType as keyof typeof AGREEMENT_TYPE_LABELS]}
                </p>
              </div>
              <Badge variant={STATUS_BADGE_VARIANTS[agreement.status as keyof typeof STATUS_BADGE_VARIANTS]}>
                {STATUS_LABELS[agreement.status as keyof typeof STATUS_LABELS]}
              </Badge>
            </div>
          </CardHeader>
        </Card>

        {/* Version content viewer */}
        <Card>
          <CardHeader>
            <CardTitle>
              Agreement Content
              {displayVersion && ` - v${displayVersion.versionNumber}`}
            </CardTitle>
            {displayVersion && (
              <div className="flex items-center gap-2 mt-2">
                <Badge variant={displayVersion.status === 'ready' ? 'default' : 'outline'}>
                  {displayVersion.status}
                </Badge>
                {displayVersion._id === agreement.currentVersionId && (
                  <Badge variant="secondary">Current</Badge>
                )}
              </div>
            )}
          </CardHeader>
          <CardContent>
            {displayVersion ? (
              <Textarea
                value={displayVersion.content}
                readOnly
                className="min-h-[400px] font-mono text-sm"
              />
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No version created yet</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sidebar */}
      <div className="space-y-6">
        {/* Workflow progress */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Workflow Progress</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {Object.entries(taskStates).map(([taskName, state]: [string, any]) => (
              <div key={taskName} className="flex items-center justify-between">
                <span className="text-sm">{taskName}</span>
                <Badge
                  variant={
                    state === 'completed'
                      ? 'default'
                      : state === 'started'
                        ? 'secondary'
                        : state === 'enabled'
                          ? 'secondary'
                          : 'outline'
                  }
                >
                  {state}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Version timeline */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Version History</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Click a version to view its content
            </p>
          </CardHeader>
          <CardContent>
            {versions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No versions yet</p>
            ) : (
              <div className="space-y-3">
                {versions.map((version: any) => (
                  <button
                    key={version._id}
                    onClick={() => setSelectedVersionId(version._id)}
                    className={`w-full p-3 rounded border text-left transition-all ${
                      version._id === displayVersion?._id
                        ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
                        : version._id === agreement.currentVersionId
                          ? 'border-primary bg-primary/5 hover:bg-primary/10'
                          : 'border-border hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-medium">v{version.versionNumber}</div>
                        <div className="text-xs text-muted-foreground">
                          {new Date(version.createdAt).toLocaleDateString()}
                        </div>
                        {version.notes && (
                          <p className="text-sm mt-1">{version.notes}</p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge variant={version.status === 'ready' ? 'default' : 'outline'}>
                          {version.status}
                        </Badge>
                        {version._id === agreement.currentVersionId && (
                          <Badge variant="secondary" className="text-xs">
                            Current
                          </Badge>
                        )}
                        {version._id === displayVersion?._id && (
                          <Badge variant="outline" className="text-xs">
                            Viewing
                          </Badge>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
