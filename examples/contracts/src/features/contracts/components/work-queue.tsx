import { useMemo } from 'react'
import { Briefcase, FileText } from 'lucide-react'
import { Badge } from '@repo/ui/components/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui/components/tabs'
import type { Id } from '@/convex/_generated/dataModel'
import {
  WorkQueueTablePresenter,
  type WorkQueueColumn,
  type WorkQueueSection,
} from '@/features/work-queue/components/work-queue-table-presenter'
import { WorkQueuePageShell } from '@/features/work-queue/components/work-queue-page-shell'
import { useContractWorkQueue, useMyClaimedTasks } from '../hooks/useContractWorkQueue'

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
  const availableTasks = useContractWorkQueue()
  const myTasks = useMyClaimedTasks()

  // Split available tasks into those with actions and those without
  const { tasksWithActions, tasksWithoutActions } = useMemo(() => {
    const withActions: WorkQueueTask[] = []
    const withoutActions: WorkQueueTask[] = []

    availableTasks.forEach((task) => {
      const route = resolveTaskRoute(task)
      if (route) {
        withActions.push(task)
      } else {
        withoutActions.push(task)
      }
    })

    return { tasksWithActions: withActions, tasksWithoutActions: withoutActions }
  }, [availableTasks])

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

  const withActionsSections: WorkQueueSection<WorkQueueTask>[] = useMemo(() => {
    if (tasksWithActions.length === 0) {
      return []
    }
    return [{ key: 'all', items: tasksWithActions }]
  }, [tasksWithActions])

  const withoutActionsSections: WorkQueueSection<WorkQueueTask>[] = useMemo(() => {
    if (tasksWithoutActions.length === 0) {
      return []
    }
    return [{ key: 'all', items: tasksWithoutActions }]
  }, [tasksWithoutActions])

  const myTasksSections: WorkQueueSection<WorkQueueTask>[] = useMemo(() => {
    if (myTasks.length === 0) {
      return []
    }
    return [{ key: 'all', items: myTasks }]
  }, [myTasks])

  return (
    <Tabs defaultValue="available" className="mt-6">
      <TabsList>
        <TabsTrigger value="available">
          Available Tasks ({tasksWithActions.length})
        </TabsTrigger>
        <TabsTrigger value="my-tasks">
          My Active Tasks ({myTasks.length})
        </TabsTrigger>
        <TabsTrigger value="without-actions">
          Tasks Without Action ({tasksWithoutActions.length})
        </TabsTrigger>
      </TabsList>

      <TabsContent value="available" className="mt-4">
        <WorkQueueTablePresenter
          sections={withActionsSections}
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
      </TabsContent>

      <TabsContent value="my-tasks" className="mt-4">
        <WorkQueueTablePresenter
          sections={myTasksSections}
          columns={columns}
          getRowKey={(task) => task.workItemId}
          actions={{
            view: {
              resolve: resolveTaskRoute,
              label: 'Continue Task',
            },
          }}
          renderEmpty={
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No active tasks</p>
              <p className="text-sm mt-2">Claim a task from the Available Tasks tab to start working</p>
            </div>
          }
        />
      </TabsContent>

      <TabsContent value="without-actions" className="mt-4">
        <WorkQueueTablePresenter
          sections={withoutActionsSections}
          columns={columns}
          getRowKey={(task) => task.workItemId}
          renderEmpty={
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No automatic tasks</p>
              <p className="text-sm mt-2">
                Automatic tasks (like LLM generation/review) appear here while running
              </p>
            </div>
          }
        />
      </TabsContent>
    </Tabs>
  )
}
