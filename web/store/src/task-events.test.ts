import { describe, it, expect } from 'vitest';
import { readTaskEventStream, waitForTaskUpdates } from './task-events';
import type { TaskView } from './types';

function streamOf(frames: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const frame of frames) controller.enqueue(encoder.encode(frame));
      controller.close();
    },
  });
}

describe('readTaskEventStream', () => {
  it('yields task snapshots from SSE data frames', async () => {
    const body = streamOf([
      'data: {"task":{"id":"t1","status":"running"}}\n\n',
      'data: {"task":{"id":"t1","status":"done","result":{"finalResponse":"ok"}}}\n\n',
    ]);
    const tasks: TaskView[] = [];
    for await (const task of readTaskEventStream(body)) tasks.push(task);
    expect(tasks.map((t) => t.status)).toEqual(['running', 'done']);
  });
});

describe('waitForTaskUpdates', () => {
  it('uses openEvents when provided', async () => {
    const seen: string[] = [];
    async function* events() {
      yield { id: 't1', status: 'running' } as TaskView;
      yield { id: 't1', status: 'done', result: { finalResponse: 'hi' } } as TaskView;
    }
    const outcome = await waitForTaskUpdates('t1', {
      getTask: async () => ({ task: { id: 't1', status: 'running' } }),
      openEvents: () => events(),
      onProgress: (t) => seen.push(t.status),
    });
    expect(outcome).toEqual({ kind: 'done', text: 'hi' });
    expect(seen).toEqual(['running', 'done']);
  });

  it('falls back to polling when SSE fails', async () => {
    const statuses = ['running', 'done'] as const;
    let i = 0;
    const outcome = await waitForTaskUpdates('t1', {
      getTask: async () => {
        const status = statuses[Math.min(i++, statuses.length - 1)]!;
        return {
          task: {
            id: 't1',
            status,
            result: status === 'done' ? { finalResponse: 'polled' } : undefined,
          },
        };
      },
      openEvents: async function* () { throw new Error('sse down'); },
      intervalMs: 1,
      sleep: async () => undefined,
    });
    expect(outcome).toEqual({ kind: 'done', text: 'polled' });
  });
});
