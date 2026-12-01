import type { TaskView } from './types';
import type { TaskWaitResult } from './chat-utils';

export type TaskEventHandlers = {
  onProgress?: (task: TaskView) => void;
  signal?: AbortSignal;
  /** Fallback poll interval when SSE is unavailable. */
  intervalMs?: number;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
  getTask: (id: string) => Promise<{ task: TaskView }>;
  /** Optional SSE open — returns an async iterable of task snapshots. */
  openEvents?: (id: string, signal: AbortSignal) => AsyncIterable<TaskView>;
};

function outcomeOf(task: TaskView): TaskWaitResult | null {
  if (task.status === 'killed') return { kind: 'cancelled' };
  if (task.status === 'done') {
    const text = (task.result?.finalResponse ?? '').trim() || '（无回复）';
    return { kind: 'done', text };
  }
  if (task.status === 'failed') {
    return { kind: 'failed', text: (task.error || task.result?.finalResponse || '任务失败').trim() };
  }
  return null;
}

/** Prefer SSE task events; fall back to polling getTask. */
export async function waitForTaskUpdates(taskId: string, opts: TaskEventHandlers): Promise<TaskWaitResult> {
  const signal = opts.signal;
  if (signal?.aborted) return { kind: 'cancelled' };

  if (opts.openEvents) {
    try {
      for await (const task of opts.openEvents(taskId, signal ?? new AbortController().signal)) {
        if (signal?.aborted) return { kind: 'cancelled' };
        opts.onProgress?.(task);
        const outcome = outcomeOf(task);
        if (outcome) return outcome;
      }
      // Stream ended without terminal status — one last poll.
      const last = await opts.getTask(taskId);
      opts.onProgress?.(last.task);
      return outcomeOf(last.task) ?? { kind: 'timeout' };
    } catch (err) {
      if (signal?.aborted) return { kind: 'cancelled' };
      // Fall through to poll on SSE failure.
      if ((err as Error).name === 'AbortError') return { kind: 'cancelled' };
    }
  }

  const maxAttempts = opts.maxAttempts ?? 180;
  const intervalMs = opts.intervalMs ?? 800;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  let idle = 0;
  while (idle < maxAttempts) {
    if (signal?.aborted) return { kind: 'cancelled' };
    const g = await opts.getTask(taskId);
    opts.onProgress?.(g.task);
    const outcome = outcomeOf(g.task);
    if (outcome) return outcome;
    if (g.task.progress?.kind !== 'inquiry') idle += 1;
    await sleep(intervalMs);
  }
  return { kind: 'timeout' };
}

/** Parse an SSE byte stream into TaskView snapshots. */
export async function* readTaskEventStream(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<TaskView> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      if (signal?.aborted) return;
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() ?? '';
      for (const chunk of chunks) {
        const dataLine = chunk
          .split('\n')
          .map((l) => l.trimEnd())
          .find((l) => l.startsWith('data:'));
        if (!dataLine) continue;
        const raw = dataLine.slice(5).trim();
        if (!raw || raw === '[DONE]') continue;
        try {
          const parsed = JSON.parse(raw) as { task?: TaskView };
          if (parsed.task) yield parsed.task;
        } catch {
          /* ignore malformed frames */
        }
      }
    }
  } finally {
    try { reader.releaseLock(); } catch { /* ignore */ }
  }
}
