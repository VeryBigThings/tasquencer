import { createFileRoute } from '@tanstack/react-router'
import { Suspense, useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { convexQuery } from '@convex-dev/react-query'
import { useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/components/card'
import { Button } from '@repo/ui/components/button'
import { Alert, AlertDescription } from '@repo/ui/components/alert'
import { Textarea } from '@repo/ui/components/textarea'
import { FileText, Upload, Trash2 } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@repo/ui/components/table'
import type { Id } from '@/convex/_generated/dataModel'

export const Route = createFileRoute('/_app/contracts/policies')({
  component: PoliciesPage,
})

function PoliciesPage() {
  return (
    <div className="container mx-auto p-6 space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Policy Management</h1>
        <p className="text-muted-foreground mt-1">
          Upload and manage policy rules and example agreements
        </p>
      </div>

      <Suspense fallback={<div>Loading...</div>}>
        <PolicyRulesSection />
      </Suspense>

      <Suspense fallback={<div>Loading...</div>}>
        <ExampleAgreementsSection />
      </Suspense>
    </div>
  )
}

function PolicyRulesSection() {
  const policiesQuery = convexQuery(
    api.workflows.contracts.api.policies.listPolicyRules,
    {},
  )
  const { data: policies } = useSuspenseQuery(policiesQuery)

  const [showUpload, setShowUpload] = useState(false)

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Policy Rules</CardTitle>
          <Button onClick={() => setShowUpload(!showUpload)}>
            <Upload className="w-4 h-4 mr-2" />
            Upload Policy
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {showUpload && <PolicyUploader onComplete={() => setShowUpload(false)} />}

        {policies.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No policy rules uploaded</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Uploaded</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {policies.map((policy: any) => (
                <TableRow key={policy._id}>
                  <TableCell className="font-medium">{policy.title}</TableCell>
                  <TableCell>{policy.category || '-'}</TableCell>
                  <TableCell>
                    {new Date(policy.uploadedAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <DeactivatePolicyButton policyId={policy._id} />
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

function PolicyUploader({ onComplete }: { onComplete: () => void }) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('')
  const [extractedText, setExtractedText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const uploadPolicy = useMutation(api.workflows.contracts.api.policies.uploadPolicyRule)

  const handleUpload = async () => {
    if (!title || !extractedText) {
      setError('Title and text are required')
      return
    }

    setUploading(true)
    setError(null)
    try {
      // For text-only policies, no file upload needed
      await uploadPolicy({
        title,
        description: category,
        extractedText,
        category,
      })

      onComplete()
      setTitle('')
      setCategory('')
      setExtractedText('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4 p-4 border rounded-lg bg-muted/20">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <label className="text-sm font-medium">Title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full px-3 py-2 border rounded-md"
          placeholder="Payment Terms Policy"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Category (Optional)</label>
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full px-3 py-2 border rounded-md"
          placeholder="payment_terms, liability, etc."
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Policy Text</label>
        <Textarea
          value={extractedText}
          onChange={(e) => setExtractedText(e.target.value)}
          placeholder="Paste the policy rule text here..."
          rows={6}
          className="font-mono text-sm"
        />
      </div>

      <div className="flex gap-2">
        <Button onClick={handleUpload} disabled={uploading || !title || !extractedText}>
          {uploading ? 'Uploading...' : 'Upload Policy'}
        </Button>
        <Button variant="outline" onClick={onComplete}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

function DeactivatePolicyButton({ policyId }: { policyId: Id<'policyRules'> }) {
  const deactivate = useMutation(api.workflows.contracts.api.policies.deactivatePolicy)

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => deactivate({ ruleId: policyId })}
    >
      <Trash2 className="w-4 h-4" />
    </Button>
  )
}

function ExampleUploader({ onComplete }: { onComplete: () => void }) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('')
  const [extractedText, setExtractedText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const uploadExample = useMutation(api.workflows.contracts.api.policies.uploadExampleAgreement)

  const handleUpload = async () => {
    if (!title || !extractedText) {
      setError('Title and text are required')
      return
    }

    setUploading(true)
    setError(null)
    try {
      await uploadExample({
        title,
        description: category,
        extractedText,
        category,
      })

      onComplete()
      setTitle('')
      setCategory('')
      setExtractedText('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4 p-4 border rounded-lg bg-muted/20">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <label className="text-sm font-medium">Title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full px-3 py-2 border rounded-md"
          placeholder="Example MSA Agreement"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Category (Optional)</label>
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full px-3 py-2 border rounded-md"
          placeholder="msa, sow, nda, etc."
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Agreement Text</label>
        <Textarea
          value={extractedText}
          onChange={(e) => setExtractedText(e.target.value)}
          placeholder="Paste the example agreement text here..."
          rows={8}
          className="font-mono text-sm"
        />
      </div>

      <div className="flex gap-2">
        <Button onClick={handleUpload} disabled={uploading || !title || !extractedText}>
          {uploading ? 'Uploading...' : 'Upload Example'}
        </Button>
        <Button variant="outline" onClick={onComplete}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

function ExampleAgreementsSection() {
  const examplesQuery = convexQuery(
    api.workflows.contracts.api.policies.listExampleAgreements,
    {},
  )
  const { data: examples } = useSuspenseQuery(examplesQuery)

  const [showUpload, setShowUpload] = useState(false)

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Example Agreements</CardTitle>
          <Button onClick={() => setShowUpload(!showUpload)}>
            <Upload className="w-4 h-4 mr-2" />
            Upload Example
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {showUpload && <ExampleUploader onComplete={() => setShowUpload(false)} />}

        {examples.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No example agreements uploaded</p>
            <p className="text-sm">Optional: Upload examples to guide LLM generation style</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Uploaded</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {examples.map((example: any) => (
                <TableRow key={example._id}>
                  <TableCell className="font-medium">{example.title}</TableCell>
                  <TableCell>{example.category || '-'}</TableCell>
                  <TableCell>
                    {new Date(example.uploadedAt).toLocaleDateString()}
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
