'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Bot,
  Bug,
  Calendar,
  CalendarClock,
  ClipboardList,
  Copy,
  FileCode2,
  FileText,
  GitCommitHorizontal,
  ListChecks,
  MessageCircleQuestion,
  Notebook,
  Rocket,
  ScrollText,
  Sparkles,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Markdown } from '@/components/shared/markdown';
import { PageHeader } from '@/components/shared/page-header';
import { aiService } from '@/services/misc.service';
import { projectsService } from '@/services/projects.service';
import { apiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { AiCapability } from '@/types';

interface CapabilityMeta {
  key: AiCapability;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  needsProject: boolean;
  inputLabel?: string;
  applyLabel?: string;
}

const CAPABILITIES: CapabilityMeta[] = [
  { key: 'plan', label: 'Project plan', description: 'Milestones, phases, risks', icon: ClipboardList, needsProject: true, inputLabel: 'Extra requirements (optional)' },
  { key: 'sprint', label: 'Sprint', description: 'Two-week sprint from your backlog', icon: Zap, needsProject: true, inputLabel: 'Sprint goal (optional)', applyLabel: 'Apply sprint to board' },
  { key: 'readme', label: 'README', description: 'Production-grade README.md', icon: FileText, needsProject: true },
  { key: 'documentation', label: 'Documentation', description: 'Architecture & onboarding docs', icon: FileCode2, needsProject: true, inputLabel: 'Focus area (optional)' },
  { key: 'changelog', label: 'Changelog', description: 'From recently completed work', icon: ScrollText, needsProject: true },
  { key: 'summary', label: 'Project summary', description: 'Stakeholder-ready status', icon: Notebook, needsProject: true },
  { key: 'meeting_notes', label: 'Meeting notes', description: 'Raw notes → decisions & actions', icon: MessageCircleQuestion, needsProject: false, inputLabel: 'Paste your raw meeting notes' },
  { key: 'priorities', label: 'Task priorities', description: 'AI-triaged backlog', icon: ListChecks, needsProject: true, applyLabel: 'Apply suggested priorities' },
  { key: 'estimate', label: 'Completion estimate', description: 'Data-driven delivery date', icon: Calendar, needsProject: true },
  { key: 'delays', label: 'Delay prediction', description: 'Find work likely to slip', icon: CalendarClock, needsProject: true },
  { key: 'question', label: 'Ask anything', description: 'Q&A over project context', icon: Bot, needsProject: true, inputLabel: 'Your question' },
  { key: 'test_cases', label: 'Test cases', description: 'Given/When/Then coverage', icon: Bug, needsProject: true, inputLabel: 'Feature to test (optional)' },
  { key: 'commit_message', label: 'Commit message', description: 'Conventional commits from a diff', icon: GitCommitHorizontal, needsProject: false, inputLabel: 'Paste a diff or describe the change' },
  { key: 'release_notes', label: 'Release notes', description: 'User-facing release announcement', icon: Rocket, needsProject: true, inputLabel: 'Version or theme (optional)' },
];

const NO_PROJECT = 'none';

export default function AiAssistantPage() {
  const [capability, setCapability] = useState<CapabilityMeta>(CAPABILITIES[0]);
  const [projectId, setProjectId] = useState<string>(NO_PROJECT);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<string | null>(null);

  const status = useQuery({ queryKey: ['ai-status'], queryFn: aiService.status });
  const projects = useQuery({
    queryKey: ['projects', 'ai-picker'],
    queryFn: () => projectsService.list({ limit: 50 }),
  });

  const generate = useMutation({
    mutationFn: (apply: boolean) =>
      aiService.generate({
        type: capability.key,
        projectId: projectId === NO_PROJECT ? undefined : projectId,
        input: input || undefined,
        apply,
      }),
    onSuccess: (data, apply) => {
      setResult(data.content);
      if (apply && data.applied) {
        toast.success(
          capability.key === 'sprint'
            ? 'Sprint created and tasks added to the board!'
            : 'Suggestions applied to your tasks!',
        );
      }
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const canRun =
    (!capability.needsProject || projectId !== NO_PROJECT) &&
    (capability.key !== 'meeting_notes' && capability.key !== 'commit_message' ? true : input.trim().length > 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="AI Assistant"
        description={
          status.data
            ? `Powered by ${status.data.provider === 'openai' ? 'OpenAI GPT' : 'Google Gemini'}${status.data.configured ? '' : ' — not configured (set the API key on the server)'}`
            : 'Your project copilot'
        }
      />

      <div className="grid gap-6 lg:grid-cols-[320px,1fr]">
        {/* Capability picker */}
        <div className="space-y-1.5">
          {CAPABILITIES.map((item) => (
            <button
              key={item.key}
              onClick={() => {
                setCapability(item);
                setResult(null);
              }}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent',
                capability.key === item.key && 'border-primary bg-primary/5',
              )}
            >
              <item.icon
                className={cn('h-4 w-4 shrink-0', capability.key === item.key ? 'text-primary' : 'text-muted-foreground')}
              />
              <div className="min-w-0">
                <p className="text-sm font-medium">{item.label}</p>
                <p className="truncate text-xs text-muted-foreground">{item.description}</p>
              </div>
            </button>
          ))}
        </div>

        {/* Workbench */}
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-end gap-3">
                {capability.needsProject && (
                  <div className="min-w-56 flex-1">
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">Project</p>
                    <Select value={projectId} onValueChange={setProjectId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a project" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_PROJECT} disabled>
                          Choose a project…
                        </SelectItem>
                        {(projects.data?.items ?? []).map((project) => (
                          <SelectItem key={project.id} value={project.id}>
                            {project.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <Button
                  size="lg"
                  className="ml-auto"
                  disabled={!canRun || generate.isPending}
                  onClick={() => generate.mutate(false)}
                >
                  <Sparkles className="h-4 w-4" />
                  {generate.isPending ? 'Generating…' : `Generate ${capability.label.toLowerCase()}`}
                </Button>
              </div>

              {capability.inputLabel && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">{capability.inputLabel}</p>
                  <Textarea
                    rows={capability.key === 'meeting_notes' || capability.key === 'commit_message' ? 6 : 2}
                    placeholder={capability.inputLabel}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Output */}
          {generate.isPending ? (
            <Card>
              <CardContent className="space-y-3 p-6">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Bot className="h-4 w-4 animate-pulse text-primary" />
                  Reading project context and thinking…
                </div>
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
              </CardContent>
            </Card>
          ) : result ? (
            <Card>
              <CardContent className="p-6">
                <div className="mb-4 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Bot className="h-4 w-4 text-primary" /> {capability.label}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard.writeText(result);
                        toast.success('Copied to clipboard');
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </Button>
                    {capability.applyLabel && projectId !== NO_PROJECT && (
                      <Button size="sm" disabled={generate.isPending} onClick={() => generate.mutate(true)}>
                        <Zap className="h-3.5 w-3.5" /> {capability.applyLabel}
                      </Button>
                    )}
                  </div>
                </div>
                {capability.key === 'sprint' || capability.key === 'priorities' ? (
                  <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-4 text-xs">{prettyJson(result)}</pre>
                ) : (
                  <Markdown>{result}</Markdown>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center py-16 text-center">
                <capability.icon className="mb-3 h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">{capability.label}</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">{capability.description}. Output appears here.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')), null, 2);
  } catch {
    return raw;
  }
}
