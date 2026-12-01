import assert from 'node:assert/strict'
import { test } from 'node:test'
import { labelFromNotification, observeNotification, ProgressTracker, sanitizeDetail } from './task-progress.js'

test('labelFromNotification maps subagent and tool events', () => {
  assert.equal(
    labelFromNotification({
      method: 'subagent.started',
      params: { childSessionId: 'abcdefghijklmnop' },
    }),
    '子代理已启动：ijklmnop',
  )
  assert.equal(
    labelFromNotification({
      method: 'session.event',
      params: {
        sessionId: 's',
        event: { type: 'tool/call', data: { name: 'subagent' } },
      },
    }),
    '正在委派子代理…',
  )
  assert.equal(
    labelFromNotification({
      method: 'session.event',
      params: {
        sessionId: 's',
        event: { type: 'tool/call', data: { name: 'knowledge_search' } },
      },
    }),
    '调用工具：knowledge_search',
  )
  assert.equal(
    labelFromNotification({ method: 'session.status', params: { status: 'idle' } }),
    null,
  )
})

test('observeNotification extracts draft text and tool detail', () => {
  const draft = observeNotification({
    method: 'session.event',
    params: {
      sessionId: 's',
      event: {
        type: 'assistant/message',
        data: { message: { content: [{ type: 'text', text: '勾股定理说…' }] } },
      },
    },
  })
  assert.equal(draft?.draft, '勾股定理说…')

  const tool = observeNotification({
    method: 'session.event',
    params: {
      sessionId: 's',
      event: {
        type: 'tool/call',
        data: { name: 'wait_agent', arguments: { id: 'abc', api_key: 'secret-value' } },
      },
    },
  })
  assert.equal(tool?.step?.toolName, 'wait_agent')
  assert.match(tool?.step?.detail ?? '', /api_key":"\*\*\*"/)
  assert.doesNotMatch(tool?.step?.detail ?? '', /secret-value/)
})

test('ProgressTracker tracks agents tree and draft', async () => {
  const writes: string[] = []
  const tracker = new ProgressTracker((p) => {
    writes.push(p.label)
  }, 20, 24, 'root-session')
  tracker.observe({ method: 'subagent.started', params: { childSessionId: 'child-aaaa', name: '证明A' } })
  tracker.observe({
    method: 'session.event',
    params: {
      sessionId: 'root-session',
      event: { type: 'tool/call', data: { name: 'wait_agent' } },
    },
  })
  tracker.observe({
    method: 'session.event',
    params: {
      sessionId: 'root-session',
      event: {
        type: 'assistant/attempt',
        data: { stream: [{ type: 'text-chunks', texts: ['部分回复'] }] },
      },
    },
  })
  tracker.observe({
    method: 'session.event',
    params: {
      sessionId: 'child-aaaa',
      event: {
        type: 'assistant/message',
        data: { message: { content: [{ type: 'text', text: '子代理草稿不应覆盖' }] } },
      },
    },
  })
  await new Promise((r) => setTimeout(r, 40))
  tracker.flush()
  const snap = tracker.snapshot()
  assert.equal(snap.agents?.length, 1)
  assert.equal(snap.agents?.[0]?.status, 'running')
  assert.ok(snap.steps.some((s) => s.parentId === 'child-aaaa'))
  assert.equal(snap.draft, '部分回复')
  assert.ok(writes.length >= 1)
  tracker.dispose()
})

test('extractStreamText accepts text-delta chunks', () => {
  const patch = observeNotification({
    method: 'session.event',
    params: {
      sessionId: 's',
      event: {
        type: 'assistant/attempt',
        data: {
          stream: [
            { type: 'chunk', chunk: { type: 'text-delta', text: '甲' } },
            { type: 'chunk', chunk: { type: 'text-delta', text: '乙' } },
          ],
        },
      },
    },
  })
  assert.equal(patch?.draft, '甲乙')
})

test('sanitizeDetail redacts secrets and truncates', () => {
  assert.match(sanitizeDetail({ token: 'abc123' }) ?? '', /\*\*\*/)
  assert.doesNotMatch(sanitizeDetail({ token: 'abc123' }) ?? '', /abc123/)
  assert.ok((sanitizeDetail('x'.repeat(400))?.length ?? 0) <= 180)
})
