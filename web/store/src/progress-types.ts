/** Shared shapes for task.progress.working projected into the store chat UI. */

export type ProgressStepKind = 'tool' | 'subagent' | 'turn' | 'text' | 'other';

export type ProgressStep = {
  id: string;
  label: string;
  done?: boolean;
  kind?: ProgressStepKind;
  toolName?: string;
  detail?: string;
  parentId?: string;
};

export type ProgressAgent = {
  id: string;
  name: string;
  status: 'running' | 'done' | 'error';
};

export type WorkingProgressView = {
  kind: 'working';
  label?: string;
  steps?: ProgressStep[];
  agents?: ProgressAgent[];
  draft?: string;
};

export type RunSummary = {
  label: string;
  steps: ProgressStep[];
  agents?: ProgressAgent[];
};
