import type { Approval, ChatItem, ChatMessage, TaskInquiry } from './types';

const HIDDEN_ASSISTANT = /^(（执行中…）|已提交，等待审批通过后执行。)$/;

export function buildChatTimeline(input: {
  messages: ChatMessage[];
  sending?: boolean;
  awaitingApproval?: boolean;
  pendingApprovals?: Approval[];
  runPhase?: 'queued' | 'running';
  runDraft?: string;
  inquiry?: TaskInquiry;
}): ChatItem[] {
  const items: ChatItem[] = [];
  input.messages.forEach((message, messageIndex) => {
    if (message.role === 'assistant' && (message.pending || HIDDEN_ASSISTANT.test(message.text.trim()))) {
      return;
    }
    if (message.role === 'user') {
      items.push({ kind: 'user', text: message.text, messageIndex });
      return;
    }
    items.push({
      kind: 'assistant',
      text: message.text,
      streaming: message.streaming,
      runSummary: message.runSummary,
      messageIndex,
    });
  });

  const pending = (input.pendingApprovals ?? []).filter((a) => a.status === 'pending');
  if (input.inquiry && input.inquiry.questions.length > 0) {
    const question = input.inquiry.questions[0]!;
    items.push({
      kind: 'inquiry',
      requestId: input.inquiry.requestId,
      questionId: question.id,
      prompt: question.header ? `${question.header} · ${question.prompt}` : question.prompt,
      options: question.options,
      multiSelect: question.multiSelect,
      detail: question.detail,
    });
  } else if (input.sending && input.awaitingApproval && pending.length === 0) {
    items.push({ kind: 'status', phase: 'queued', label: '等待审批' });
  } else if (input.sending && input.runPhase === 'queued') {
    items.push({ kind: 'status', phase: 'queued', label: '排队中' });
  }

  const draft = input.runDraft?.trim();
  if (input.sending && draft && !input.inquiry) {
    items.push({ kind: 'draft', text: draft });
  }

  for (const approval of pending) {
    items.push({
      kind: 'approval',
      approvalId: approval.id,
      action: approval.action,
      level: approval.level,
      status: 'pending',
    });
  }
  return items;
}

export function liveStripText(input: {
  error?: string | null;
  sending?: boolean;
  awaitingApproval?: boolean;
  pendingCount?: number;
  runPhase?: 'queued' | 'running';
  runLabel?: string;
  inquiry?: boolean;
  queueCount?: number;
}): string {
  if (input.error) return '待重试';
  if (input.inquiry) return '等待你选择方向';
  if (input.awaitingApproval || (input.pendingCount ?? 0) > 0) return '等待审批';
  if (input.sending && input.runPhase === 'queued') return '排队中';
  if (input.sending) {
    const base = input.runLabel?.trim() || '正在处理';
    const queued = input.queueCount ?? 0;
    return queued > 0 ? `${base} · 已排队 ${queued} 条` : base;
  }
  return '就绪';
}

export function suggestionChips(agentName: string, description?: string): string[] {
  const base = [
    '帮我梳理一下当前能做什么',
    '用两个子代理并行完成一件事，并汇报进度',
    '把结论写成简短要点',
  ];
  if (description?.includes('知识') || description?.includes('检索')) {
    return ['查一下相关资料并引用出处', ...base.slice(1)];
  }
  if (agentName.includes('审批') || description?.includes('审批')) {
    return ['发起一个需要审批的只读查询', ...base.slice(1)];
  }
  return base;
}
