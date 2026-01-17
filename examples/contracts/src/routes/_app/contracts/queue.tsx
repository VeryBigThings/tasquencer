import { createFileRoute } from '@tanstack/react-router'
import { ContractsWorkQueuePage } from '@/features/contracts/components/work-queue'

export const Route = createFileRoute('/_app/contracts/queue')({
  component: ContractsWorkQueuePage,
  loader: () => ({
    crumb: 'Work Queue',
  }),
})
