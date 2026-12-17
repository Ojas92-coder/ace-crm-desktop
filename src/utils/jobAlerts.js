const DONE_STATUSES = ['completed', 'approved', 'published']

function isDone(item) {
  return DONE_STATUSES.includes(String(item?.status || '').toLowerCase())
}

function isOverdue(item) {
  if (!item?.dueDate || isDone(item)) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return new Date(item.dueDate).getTime() < today.getTime()
}

function isDueToday(item) {
  if (!item?.dueDate || isDone(item)) return false
  return new Date(item.dueDate).toDateString() === new Date().toDateString()
}

function ownerName(task) {
  return task?.assigneeId?.username || task?.assigneeId?.fullName || task?.assigneeId?.email || 'Unassigned'
}

function ownerId(task) {
  return task?.assigneeId?._id || task?.assigneeId || 'unassigned'
}

function clientInfo(task) {
  return task?.clientId ? { id: task.clientId._id || task.clientId, name: task.clientId.name || 'Client' } : null
}

function makeAlert(task, kind, severity, message) {
  return {
    id: `local-task-${task._id}-${kind}`,
    jobId: task._id,
    jobType: task.type === 'approval' ? 'approval' : 'task',
    kind,
    severity,
    title: task.title || task.description || 'Untitled job',
    message,
    status: task.status || 'open',
    priority: task.priority || null,
    dueDate: task.dueDate || task.completedAt || task.createdAt,
    client: clientInfo(task),
    owner: { id: ownerId(task), name: ownerName(task) }
  }
}

export function buildTaskAlertData(tasks = [], scope = 'user') {
  const alerts = []
  const byUser = {}

  tasks.forEach(task => {
    if (isDone(task)) {
      if (task.completedAt || task.completionRemark) {
        alerts.push(makeAlert(task, 'completed', 'success', `Work completed${task.completionRemark ? `: ${task.completionRemark}` : '.'}`))
      }
      return
    }

    alerts.push(makeAlert(task, 'assigned', 'info', 'Job is assigned and still open.'))

    if (!task.assigneeId) {
      alerts.push(makeAlert(task, 'unassigned', 'warning', 'Task has no assigned user.'))
    }
    if (task.type === 'approval' && ['new', 'in_progress'].includes(String(task.status || '').toLowerCase())) {
      alerts.push(makeAlert(task, 'pending_approval', 'warning', 'Approval is waiting for review.'))
    }
    if (['high', 'urgent'].includes(String(task.priority || '').toLowerCase())) {
      alerts.push(makeAlert(task, 'priority', task.priority === 'urgent' ? 'critical' : 'warning', `${task.priority} priority job is still open.`))
    }
    if (isOverdue(task)) {
      alerts.push(makeAlert(task, 'overdue', 'critical', 'Job is overdue and still pending.'))
    } else if (isDueToday(task)) {
      alerts.push(makeAlert(task, 'due_today', 'warning', 'Job is due today.'))
    }
  })

  alerts.forEach(alert => {
    const id = alert.owner?.id || 'unassigned'
    if (!byUser[id]) byUser[id] = { userId: id, name: alert.owner?.name || 'Unassigned', total: 0, critical: 0, warning: 0 }
    byUser[id].total += 1
    if (alert.severity === 'critical') byUser[id].critical += 1
    if (alert.severity === 'warning') byUser[id].warning += 1
  })

  const summary = alerts.reduce((acc, alert) => {
    acc.total += 1
    acc[alert.severity] = (acc[alert.severity] || 0) + 1
    acc.byKind[alert.kind] = (acc.byKind[alert.kind] || 0) + 1
    return acc
  }, { total: 0, critical: 0, warning: 0, info: 0, byKind: {} })

  return {
    scope,
    summary,
    byUser: Object.values(byUser).sort((a, b) => b.critical - a.critical || b.total - a.total),
    alerts
  }
}

export function mergeOrFallbackAlerts(remoteData, tasks, scope) {
  const localData = buildTaskAlertData(tasks, scope)
  if (!remoteData || !remoteData.summary || remoteData.summary.total === 0) {
    return localData
  }

  const remoteAlerts = Array.isArray(remoteData.alerts) ? remoteData.alerts : []
  const existingIds = new Set(remoteAlerts.map(alert => alert.id))
  const mergedAlerts = [
    ...remoteAlerts,
    ...localData.alerts.filter(alert => alert.kind === 'completed' && !existingIds.has(alert.id))
  ]

  const summary = mergedAlerts.reduce((acc, alert) => {
    const severity = alert.severity || 'info'
    acc.total += 1
    acc[severity] = (acc[severity] || 0) + 1
    acc.byKind[alert.kind] = (acc.byKind[alert.kind] || 0) + 1
    return acc
  }, { total: 0, critical: 0, warning: 0, info: 0, success: 0, byKind: {} })

  const byUser = {}
  mergedAlerts.forEach(alert => {
    const id = alert.owner?.id || 'unassigned'
    if (!byUser[id]) {
      byUser[id] = { userId: id, name: alert.owner?.name || 'Unassigned', total: 0, critical: 0, warning: 0, success: 0, info: 0 }
    }
    byUser[id].total += 1
    const severity = alert.severity || 'info'
    byUser[id][severity] += 1
  })

  return {
    ...remoteData,
    alerts: mergedAlerts,
    summary,
    byUser: Object.values(byUser).sort((a, b) => b.critical - a.critical || b.total - a.total)
  }
}
