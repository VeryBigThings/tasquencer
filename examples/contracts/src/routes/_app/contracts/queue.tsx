import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/contracts/queue')({
  component: QueuePage,
})

function QueuePage() {
  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold">Work Queue</h1>
      <p className="text-muted-foreground mt-2">Your contracts tasks</p>
    </div>
  )
}
