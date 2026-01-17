import { useMemo } from 'react'
import { Briefcase, FileText } from 'lucide-react'
import { Badge } from '@repo/ui/components/badge'
import type { Id } from '@/convex/_generated/dataModel'
import {
  WorkQueueTablePresenter,
  type WorkQueueColumn,
  type WorkQueueSection,
} from '@/features/work-queue/components/work-queue-table-presenter'
import { WorkQueuePageShell } from '@/features/work-queue/components/work-queue-page-shell'
import { useContractWorkQueue } from '../hooks/useContractWorkQueue'

type WorkQueueTask = {
  workItemId: Id<'tasquencerWorkItems'>
  workItemState: 'initialized' | 'started' | 'completed' | 'failed' | 'canceled'
  taskName: string
  priority: 'routine' | 'urgent'
  workflowName: string
  agreement: {
    _id: Id<'agreements'>
    title: string
    clientName: string
    agreementType: 'msa' | 'sow' | 'nda' | 'other'
    status: string
  } | null
}

function resolveTaskRoute(task: WorkQueueTask) {
  // Task names from the workflow metadata
  const taskName = task.taskName.toLowerCase()

  if (taskName.includes('setup') || taskName.includes('policies')) {
    return {
      to: '/contracts/tasks/setup/$workItemId',
      params: { workItemId: task.workItemId },
    }
  }
  if (taskName.includes('upload') || taskName.includes('draft')) {
    return {
      to: '/contracts/tasks/upload/$workItemId',
      params: { workItemId: task.workItemId },
    }
  }
  if (taskName.includes('apply') || taskName.includes('proposal')) {
    return {
      to: '/contracts/tasks/apply/$workItemId',
      params: { workItemId: task.workItemId },
    }
  }
  return null
}

export function ContractsWorkQueuePage() {
  return (
    <WorkQueuePageShell
      header={{
        badge: { icon: Briefcase, label: 'Team Tasks' },
        title: 'Contracts Work Queue',
        description: 'Review pending tasks and claim what you can work on.',
      }}
      fallback={<div>Loading work queue...</div>}
    >
      <ContractsWorkQueueContent />
    </WorkQueuePageShell>
  )
}

function ContractsWorkQueueContent() {
  const tasks = useContractWorkQueue()

  const columns: WorkQueueColumn<WorkQueueTask>[] = useMemo(
    () => [
      {
        key: 'task',
        header: 'Task',
        render: (task) => (
          <div>
            <div className="font-semibold">{task.taskName}</div>
            <div className="text-xs text-muted-foreground">
              {task.workflowName}
            </div>
          </div>
        ),
      },
      {
        key: 'agreement',
        header: 'Agreement',
        render: (task) => (
          <div className="flex flex-col">
            <span className="font-medium">{task.agreement?.title ?? 'N/A'}</span>
            <span className="text-sm text-muted-foreground">{task.agreement?.clientName ?? 'N/A'}</span>
          </div>
        ),
      },
      {
        key: 'priority',
        header: 'Priority',
        render: (task) => (
          <Badge variant={task.priority === 'urgent' ? 'destructive' : 'secondary'}>
            {task.priority}
          </Badge>
        ),
      },
    ],
    [],
  )

  const sections: WorkQueueSection<WorkQueueTask>[] = useMemo(() => {
    if (tasks.length === 0) {
      return []
    }

    return [
      {
        key: 'all',
        items: tasks,
      },
    ]
  }, [tasks])

  return (
    <WorkQueueTablePresenter
      sections={sections}
      columns={columns}
      getRowKey={(task) => task.workItemId}
      actions={{
        view: {
          resolve: resolveTaskRoute,
          label: 'View Task',
        },
      }}
      renderEmpty={
        <div className="text-center py-12 text-muted-foreground">
          <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p>No pending tasks in the work queue</p>
          <p className="text-sm mt-2">Tasks will appear here when they need your attention</p>
        </div>
      }
    />
  )
}
