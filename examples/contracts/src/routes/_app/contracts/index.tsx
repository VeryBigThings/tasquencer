import { createFileRoute, Link } from '@tanstack/react-router'
import { Suspense, useState } from 'react'
import { useContractsList } from '@/features/contracts/hooks/useContractsList'
import { useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { Button } from '@repo/ui/components/button'
import { Badge } from '@repo/ui/components/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/components/card'
import { FileText, Plus } from 'lucide-react'
import { STATUS_BADGE_VARIANTS, STATUS_LABELS, AGREEMENT_TYPE_LABELS } from '@/features/contracts/constants'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@repo/ui/components/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@repo/ui/components/select'
import type { Doc } from '@/convex/_generated/dataModel'

export const Route = createFileRoute('/_app/contracts/')({
  component: ContractsPage,
  loader: () => ({
    crumb: 'Contracts',
  }),
})

function ContractsPage() {
  return (
    <div className="container mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Contracts</h1>
          <p className="text-muted-foreground mt-1">
            Manage legal agreements with LLM-powered generation and review
          </p>
        </div>
        <CreateAgreementButton />
      </div>

      <Suspense fallback={<div>Loading agreements...</div>}>
        <AgreementsList />
      </Suspense>
    </div>
  )
}

function AgreementsList() {
  const [statusFilter, setStatusFilter] = useState<Doc<'agreements'>['status'] | 'all'>('all')

  const allAgreements = useContractsList()

  const filteredAgreements =
    statusFilter === 'all'
      ? allAgreements
      : allAgreements.filter((a: any) => a.status === statusFilter)

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>All Agreements</CardTitle>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="generating">Generating</SelectItem>
              <SelectItem value="pending_review">Pending Review</SelectItem>
              <SelectItem value="in_review">In Review</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {filteredAgreements.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No agreements found</p>
            {statusFilter !== 'all' && <p className="text-sm">Try changing the filter</p>}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Version</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAgreements.map((agreement: any) => (
                <TableRow key={agreement._id}>
                  <TableCell className="font-medium">{agreement.title}</TableCell>
                  <TableCell>{agreement.clientName}</TableCell>
                  <TableCell>
                    {AGREEMENT_TYPE_LABELS[agreement.agreementType as keyof typeof AGREEMENT_TYPE_LABELS]}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE_VARIANTS[agreement.status as keyof typeof STATUS_BADGE_VARIANTS]}>
                      {STATUS_LABELS[agreement.status as keyof typeof STATUS_LABELS]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {agreement.currentVersionId ? 'v1' : '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      to="/contracts/$agreementId"
                      params={{ agreementId: agreement._id }}
                    >
                      <Button variant="ghost" size="sm">
                        View
                      </Button>
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

function CreateAgreementButton() {
  const [isOpen, setIsOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [clientName, setClientName] = useState('')
  const [agreementType, setAgreementType] = useState<Doc<'agreements'>['agreementType']>('msa')

  const createAgreement = useMutation(
    api.workflows.contracts.api.agreements.createAgreement,
  )

  const handleCreate = async () => {
    if (!title || !clientName) return

    await createAgreement({
      title,
      clientName,
      agreementType,
    })

    setIsOpen(false)
    setTitle('')
    setClientName('')
    setAgreementType('msa')
  }

  if (!isOpen) {
    return (
      <Button onClick={() => setIsOpen(true)}>
        <Plus className="w-4 h-4 mr-2" />
        New Agreement
      </Button>
    )
  }

  return (
    <Card className="absolute right-6 top-20 z-50 w-96">
      <CardHeader>
        <CardTitle>Create New Agreement</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <label className="text-sm font-medium">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full mt-1 px-3 py-2 border rounded-md"
            placeholder="MSA for Acme Corp"
          />
        </div>
        <div>
          <label className="text-sm font-medium">Client Name</label>
          <input
            type="text"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            className="w-full mt-1 px-3 py-2 border rounded-md"
            placeholder="Acme Corporation"
          />
        </div>
        <div>
          <label className="text-sm font-medium">Type</label>
          <Select value={agreementType} onValueChange={(v) => setAgreementType(v as any)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="msa">MSA</SelectItem>
              <SelectItem value="sow">SOW</SelectItem>
              <SelectItem value="nda">NDA</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleCreate} disabled={!title || !clientName}>
            Create
          </Button>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
