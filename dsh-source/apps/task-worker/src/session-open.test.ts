import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { HarnessNotification, RunResult } from '@deepseek-ai/dsh-sdk-client'
import {
  drainRootEvents,
  isSessionAlreadyExists,
  isSessionNotFound,
  promptOnSession,
  promptOnSessionUntilQuiet,
  settleWithTreeEvents,
} from './session-open.js'

function emptyResult(overrides: Partial<RunResult> = {}): RunResult {
  return {
    sessionId: 'sess',
    finalResponse: 'progress table',
    finishReason: 'completed',
    events: [],
    notifications: [],
    ...overrides,
  }
}

test('recognizes persistence not-found and already-exists from wire text', () => {
  const id = '9ed7b0b7-9d68-4797-b8f3-07c3f7483df2'
  assert.equal(isSessionNotFound(new Error(`session "${id}" not found`), id), true)
  assert.equal(isSessionNotFound(new Error('session not found'), id), true)
  assert.equal(isSessionAlreadyExists(new Error(`session "${id}" already exists`), id), true)
  assert.equal(isSessionAlreadyExists(new Error(`session "${id}" already exists (attempts=3/3)`), id), true)
  assert.equal(isSessionAlreadyExists(new Error('session "other" already exists'), id), false)
})

test('creates on the first prompt when resume says the session is missing', async () => {
  const calls: string[] = []
  const result = await promptOnSession(
    {
      resumeSession: async (id) => {
        calls.push(`resume:${id}`)
        throw new Error(`session "${id}" not found`)
      },
      run: async (input, options) => {
        calls.push(`run:${options.sessionId}:${input}`)
        return 'created'
      },
    },
    'sess-new',
    'hi',
  )
  assert.equal(result, 'created')
  assert.deepEqual(calls, ['resume:sess-new', 'run:sess-new:hi'])
})

test('resumes then prompts when the session is already persisted', async () => {
  const calls: string[] = []
  const result = await promptOnSession(
    {
      resumeSession: async (id) => { calls.push(`resume:${id}`) },
      run: async (input, options) => {
        calls.push(`run:${options.sessionId}:${input}`)
        return 'continued'
      },
    },
    'sess-old',
    'next',
  )
  assert.equal(result, 'continued')
  assert.deepEqual(calls, ['resume:sess-old', 'run:sess-old:next'])
})

test('binds workspace after resume and before the prompt', async () => {
  const calls: string[] = []
  const result = await promptOnSession(
    {
      resumeSession: async (id) => { calls.push(`resume:${id}`) },
      run: async (input, options) => {
        calls.push(`run:${options.sessionId}:${input}`)
        return 'bound'
      },
    },
    'sess-old',
    'next',
    async (id) => { calls.push(`bind:${id}`) },
  )
  assert.equal(result, 'bound')
  assert.deepEqual(calls, ['resume:sess-old', 'bind:sess-old', 'run:sess-old:next'])
})

test('does not bind workspace when the session is created on first prompt', async () => {
  const calls: string[] = []
  await promptOnSession(
    {
      resumeSession: async (id) => {
        calls.push(`resume:${id}`)
        throw new Error(`session "${id}" not found`)
      },
      run: async (input, options) => {
        calls.push(`run:${options.sessionId}:${input}`)
        return 'created'
      },
    },
    'sess-new',
    'hi',
    async (id) => { calls.push(`bind:${id}`) },
  )
  assert.deepEqual(calls, ['resume:sess-new', 'run:sess-new:hi'])
})

test('recovers create collisions by resuming then prompting again', async () => {
  const calls: string[] = []
  let resumes = 0
  let runs = 0
  const result = await promptOnSession(
    {
      resumeSession: async (id) => {
        calls.push(`resume:${id}`)
        resumes += 1
        if (resumes === 1) throw new Error(`session "${id}" not found`)
      },
      run: async (input, options) => {
        calls.push(`run:${options.sessionId}:${input}`)
        runs += 1
        if (runs === 1) throw new Error(`session "${options.sessionId}" already exists`)
        return 'recovered'
      },
    },
    'sess-race',
    'hi',
  )
  assert.equal(result, 'recovered')
  assert.deepEqual(calls, [
    'resume:sess-race',
    'run:sess-race:hi',
    'resume:sess-race',
    'run:sess-race:hi',
  ])
})

test('binds workspace after the recovered resume, before the second prompt', async () => {
  const calls: string[] = []
  let resumes = 0
  let runs = 0
  await promptOnSession(
    {
      resumeSession: async (id) => {
        calls.push(`resume:${id}`)
        resumes += 1
        if (resumes === 1) throw new Error(`session "${id}" not found`)
      },
      run: async (input, options) => {
        calls.push(`run:${options.sessionId}:${input}`)
        runs += 1
        if (runs === 1) throw new Error(`session "${options.sessionId}" already exists`)
        return 'recovered'
      },
    },
    'sess-race',
    'hi',
    async (id) => { calls.push(`bind:${id}`) },
  )
  assert.deepEqual(calls, [
    'resume:sess-race',
    'run:sess-race:hi',
    'resume:sess-race',
    'bind:sess-race',
    'run:sess-race:hi',
  ])
})

test('drainRootEvents keeps only root session.event payloads', () => {
  const queue: HarnessNotification[] = [
    {
      method: 'session.event',
      params: {
        sessionId: 'child',
        event: { type: 'assistant/message', seq: 0, time: 0, data: { turn: 1, message: { content: [{ type: 'text', text: 'child' }] } } },
      },
    },
    {
      method: 'subagent.finished',
      params: { parentSessionId: 'root', childSessionId: 'child' },
    },
    {
      method: 'session.event',
      params: {
        sessionId: 'root',
        event: {
          type: 'assistant/message',
          seq: 1,
          time: 1,
          data: { turn: 2, message: { content: [{ type: 'text', text: 'summary' }] } },
        },
      },
    },
  ]
  const events = drainRootEvents({ tryNext: () => queue.shift() }, 'root')
  assert.equal(events.length, 1)
  assert.equal(events[0]?.type, 'assistant/message')
})

test('settleWithTreeEvents prefers the last root assistant message after wait', () => {
  const settled = settleWithTreeEvents(emptyResult(), [
    {
      type: 'assistant/message',
      seq: 0,
      time: 0,
      data: { turn: 1, message: { role: 'assistant', content: [{ type: 'text', text: '进行中' }] } },
    } as RunResult['events'][number],
    {
      type: 'turn/end',
      seq: 1,
      time: 1,
      data: { turn: 1, reason: { kind: 'completed' } },
    } as RunResult['events'][number],
    {
      type: 'assistant/message',
      seq: 2,
      time: 2,
      data: { turn: 2, message: { role: 'assistant', content: [{ type: 'text', text: '六路合并完成' }] } },
    } as RunResult['events'][number],
    {
      type: 'turn/end',
      seq: 3,
      time: 3,
      data: { turn: 2, reason: { kind: 'completed' } },
    } as RunResult['events'][number],
  ])
  assert.equal(settled.finalResponse, '六路合并完成')
  assert.equal(settled.finishReason, 'completed')
})

test('promptOnSessionUntilQuiet waits after first idle and folds settlement text', async () => {
  const calls: string[] = []
  const queue: HarnessNotification[] = []
  const result = await promptOnSessionUntilQuiet(
    {
      resumeSession: async (id) => {
        calls.push(`resume:${id}`)
        throw new Error(`session "${id}" not found`)
      },
      run: async (input, options) => {
        calls.push(`run:${options.sessionId}:${input}`)
        queue.push({
          method: 'session.event',
          params: {
            sessionId: options.sessionId,
            event: {
              type: 'assistant/message',
              seq: 0,
              time: 0,
              data: { turn: 1, message: { role: 'assistant', content: [{ type: 'text', text: '进行中' }] } },
            },
          },
        })
        return emptyResult({ sessionId: options.sessionId, finalResponse: '进行中' })
      },
      client: {
        subscribeSessionTree: () => ({
          tryNext: () => queue.shift(),
          next: async () => {
            throw new Error('unused')
          },
          close: () => undefined,
          [Symbol.asyncIterator]: async function* () {},
        }),
        request: async (method, params) => {
          calls.push(`${method}:${JSON.stringify(params)}`)
          queue.push({
            method: 'session.event',
            params: {
              sessionId: 'sess-new',
              event: {
                type: 'assistant/message',
                seq: 1,
                time: 1,
                data: { turn: 2, message: { role: 'assistant', content: [{ type: 'text', text: '汇总完成' }] } },
              },
            },
          })
          queue.push({
            method: 'session.event',
            params: {
              sessionId: 'sess-new',
              event: { type: 'turn/end', seq: 2, time: 2, data: { turn: 2, reason: { kind: 'completed' } } },
            },
          })
          return {}
        },
      },
    },
    'sess-new',
    'fan out',
  )
  assert.equal(result.finalResponse, '汇总完成')
  assert.deepEqual(calls, [
    'resume:sess-new',
    'run:sess-new:fan out',
    'session/wait:{"sessionId":"sess-new"}',
  ])
})
