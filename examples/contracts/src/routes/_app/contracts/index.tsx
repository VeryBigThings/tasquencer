import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/contracts/')({
  component: ContractsPage,
})

function ContractsPage() {
  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold">Contracts</h1>
      <p className="text-muted-foreground mt-2">
        Manage legal agreements with LLM-powered generation and review
      </p>
    </div>
  )
}
