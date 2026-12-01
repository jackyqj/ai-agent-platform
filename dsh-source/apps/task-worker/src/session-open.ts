import {
  validatedSessionEvent,
  type HarnessNotification,
  type NotificationSubscription,
  type RunResult,
} from '@deepseek-ai/dsh-sdk-client'

export function errorText(err: unknown): string {
  if (err instanceof Error) {
    const cause = err.cause instanceof Error ? ` ${err.cause.message}` : ''
    return `${err.message}${cause}`
  }
  return String(err)
}

export function isSessionNotFound(err: unknown, sessionId: string): boolean {
  const text = errorText(err)
  return text.includes(`session "${sessionId}" not found`) || /\bsession not found\b/i.test(text)
}

export function isSessionAlreadyExists(err: unknown, sessionId: string): boolean {
  return errorText(err).includes(`session "${sessionId}" already exists`)
}

export interface SessionRuntime<T> {
  resumeSession(sessionId: string): Promise<unknown>
  run(input: string, options: { sessionId: string }): Promise<T>
}

/** Harness that can wait for managed descendants after the first parent idle. */
export interface SessionTreeRuntime {
  resumeSession(sessionId: string): Promise<unknown>
  run(
    input: string,
    options: { sessionId: string; onNotification?: (notification: HarnessNotification) => void },
  ): Promise<RunResult>
  client: {
    subscribeSessionTree(sessionId: string): NotificationSubscription
    request(method: string, params?: object): Promise<unknown>
  }
}

/** Resume when present and bind workspace only then; otherwise the first prompt creates. */
export async function promptOnSession<T>(
  harness: SessionRuntime<T>,
  sessionId: string,
  input: string,
  bindWorkspace?: (sessionId: string) => Promise<void>,
): Promise<T> {
  let resumed = false
  try {
    await harness.resumeSession(sessionId)
    resumed = true
  } catch (err) {
    if (!isSessionNotFound(err, sessionId)) throw err
  }
  if (resumed) await bindWorkspace?.(sessionId)
  try {
    return await harness.run(input, { sessionId })
  } catch (err) {
    if (resumed || !isSessionAlreadyExists(err, sessionId)) throw err
    await harness.resumeSession(sessionId)
    await bindWorkspace?.(sessionId)
    return harness.run(input, { sessionId })
  }
}

/**
 * Like {@link promptOnSession}, then `session/wait` so subagent settlement and
 * the parent's follow-up summary turn are included before the task completes.
 */
export async function promptOnSessionUntilQuiet(
  harness: SessionTreeRuntime,
  sessionId: string,
  input: string,
  bindWorkspace?: (sessionId: string) => Promise<void>,
  onNotification?: (notification: HarnessNotification) => void,
): Promise<RunResult> {
  let resumed = false
  try {
    await harness.resumeSession(sessionId)
    resumed = true
  } catch (err) {
    if (!isSessionNotFound(err, sessionId)) throw err
  }
  if (resumed) await bindWorkspace?.(sessionId)

  // Keep a tree subscription across run + wait so settlement notifications are not dropped
  // between HarnessSession.run's first-idle return and session/wait.
  const subscription = harness.client.subscribeSessionTree(sessionId)
  const pump = onNotification
    ? setInterval(() => {
      let notification: HarnessNotification | undefined
      while ((notification = subscription.tryNext()) !== undefined) {
        onNotification(notification)
      }
    }, 250)
    : undefined
  try {
    let result: RunResult
    try {
      result = await harness.run(input, {
        sessionId,
        ...(onNotification ? { onNotification } : {}),
      })
    } catch (err) {
      if (resumed || !isSessionAlreadyExists(err, sessionId)) throw err
      await harness.resumeSession(sessionId)
      await bindWorkspace?.(sessionId)
      result = await harness.run(input, {
        sessionId,
        ...(onNotification ? { onNotification } : {}),
      })
    }
    await harness.client.request('session/wait', { sessionId })
    return settleWithTreeEvents(result, drainRootEvents(subscription, sessionId))
  } finally {
    if (pump) clearInterval(pump)
    subscription.close()
  }
}

/** Drain already-delivered root `session.event` notifications without waiting. */
export function drainRootEvents(
  subscription: Pick<NotificationSubscription, 'tryNext'>,
  sessionId: string,
): RunResult['events'] {
  const events: RunResult['events'] = []
  let notification: HarnessNotification | undefined
  while ((notification = subscription.tryNext()) !== undefined) {
    if (notification.method !== 'session.event') continue
    if (notification.params.sessionId !== sessionId) continue
    events.push(validatedSessionEvent(notification.params.event))
  }
  return events
}

/** Prefer the last root assistant text / turn-end after tree settlement. */
export function settleWithTreeEvents(result: RunResult, treeEvents: RunResult['events']): RunResult {
  if (treeEvents.length === 0) return result
  const text = lastAssistantText(treeEvents)
  const finishReason = lastFinishReason(treeEvents)
  return {
    ...result,
    finalResponse: text || result.finalResponse,
    finishReason: finishReason ?? result.finishReason,
    events: treeEvents,
  }
}

function lastAssistantText(events: RunResult['events']): string {
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index]
    if (event?.type !== 'assistant/message') continue
    return event.data.message.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('')
  }
  return ''
}

function lastFinishReason(events: RunResult['events']): string | undefined {
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index]
    if (event?.type === 'turn/end') return event.data.reason.kind
  }
  return undefined
}
