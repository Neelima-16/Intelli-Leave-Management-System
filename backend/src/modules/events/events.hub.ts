import { EventEmitter } from 'node:events';

export type WorkspaceEventName =
  | 'leave.updated'
  | 'cover.updated'
  | 'notification.created'
  | 'timetable.updated'
  | 'directory.updated'
  | 'sync.required';

export interface WorkspaceEvent {
  type: WorkspaceEventName;
  payload: Record<string, unknown>;
}

const bus = new EventEmitter();
bus.setMaxListeners(200);

export function emitWorkspaceEvent(
  type: WorkspaceEventName,
  payload: Record<string, unknown> = {}
): void {
  bus.emit('workspace', { type, payload } satisfies WorkspaceEvent);
}

export function shouldDeliverEvent(
  evt: WorkspaceEvent,
  user: { employeeId: string; department: string | null; roles: string[] }
): boolean {
  if (user.roles.includes('Principal')) return true;
  const recipientId = typeof evt.payload.recipientId === 'string' ? evt.payload.recipientId : null;
  if (recipientId) return recipientId === user.employeeId;
  const department = typeof evt.payload.department === 'string' ? evt.payload.department : null;
  if (department) return department === user.department;
  return true;
}

export function subscribeWorkspaceEvents(
  listener: (event: WorkspaceEvent) => void
): () => void {
  bus.on('workspace', listener);
  return () => bus.off('workspace', listener);
}
