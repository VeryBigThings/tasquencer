import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/contracts/policies')({
  component: PoliciesPage,
})

function PoliciesPage() {
  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold">Policy Management</h1>
      <p className="text-muted-foreground mt-2">
        Upload and manage policy rules and example agreements
      </p>
    </div>
  )
}
