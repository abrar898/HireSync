import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, Copy, Globe2, Server } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiError, questionsApi, sessionsApi } from '@/lib/api';
import { cn, copyToClipboard, inviteLink, LANGUAGES } from '@/lib/utils';
import type { Question } from '@/types';
import { DifficultyBadge, Spinner } from '@/components/ui';

const DURATIONS = [30, 45, 60, 90];

export function SessionCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [questionId, setQuestionId] = useState(params.get('question') ?? '');
  const [language, setLanguage] = useState('javascript');
  const [duration, setDuration] = useState(45);
  const [title, setTitle] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [created, setCreated] = useState<{ id: string; token: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const { data: questions = [] } = useQuery({
    queryKey: ['questions'],
    queryFn: () => questionsApi.list({ limit: 100 }),
    select: (res) => (res.data.questions ?? []) as Question[],
  });
  const selected = questions.find((q) => q.id === questionId);

  const create = useMutation({
    mutationFn: () =>
      sessionsApi.create({
        language,
        durationMin: duration,
        title: title.trim() || undefined,
        questionId: questionId || undefined,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      }),
    onSuccess: ({ data }) => {
      setCreated({ id: data.session_id ?? data.session.id, token: data.inviteToken });
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
    },
    onError: (err) => toast.error(apiError(err, 'Could not create the interview')),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  const copy = async () => {
    if (!created) return;
    if (await copyToClipboard(inviteLink(created.token))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (created) {
    return (
      <div className="mx-auto max-w-lg animate-fade-up">
        <div className="card p-6 sm:p-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success"><Check className="h-6 w-6" /></span>
          <h1 className="mt-5 text-2xl font-bold">Your interview is ready</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Send this link to your candidate. The first person to open it takes the candidate seat.</p>
          <label htmlFor="invite" className="label mt-6">Invite link</label>
          <div className="flex gap-2">
            <input id="invite" readOnly className="input font-mono text-xs" value={inviteLink(created.token)} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn-outline btn-icon shrink-0" onClick={copy} aria-label="Copy invite link">
              {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Link to="/sessions" className="btn-outline">All interviews</Link>
            <button type="button" className="btn-primary" onClick={() => navigate(`/session/${created.id}`)}>
              Open the room <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl animate-fade-up">
      <Link to="/sessions" className="btn-ghost btn-sm -ml-3 mb-4"><ArrowLeft className="h-4 w-4" /> Interviews</Link>
      <h1 className="text-2xl font-bold sm:text-3xl">New interview</h1>
      <p className="mt-1 text-sm text-muted-foreground">Choose a problem and a language. You can change the code in the room.</p>

      <form onSubmit={onSubmit} className="card mt-6 space-y-6 p-5 sm:p-6">
        <div>
          <label htmlFor="question" className="label">Question</label>
          <select id="question" className="input" value={questionId} onChange={(e) => setQuestionId(e.target.value)}>
            <option value="">Blank editor (no question)</option>
            {questions.map((q) => (
              <option key={q.id} value={q.id}>{q.title} · {q.difficulty}</option>
            ))}
          </select>
          {selected && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <DifficultyBadge difficulty={selected.difficulty} />
              {selected.tags.map((t) => <span key={t} className="badge bg-muted text-muted-foreground">{t}</span>)}
              <span>~{selected.timeEstimateMinutes} min</span>
            </div>
          )}
        </div>

        <fieldset>
          <legend className="label">Language</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LANGUAGES.map((l) => (
              <label
                key={l.value}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition',
                  language === l.value ? 'border-primary bg-accent text-accent-foreground ring-2 ring-primary/20' : 'hover:bg-muted'
                )}
              >
                <input type="radio" name="language" value={l.value} checked={language === l.value} onChange={() => setLanguage(l.value)} className="sr-only" />
                {l.label}
                {l.runsInBrowser ? <Globe2 className="h-3.5 w-3.5 opacity-60" aria-label="Runs in the browser" /> : <Server className="h-3.5 w-3.5 opacity-40" aria-label="Needs the sandbox service" />}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            <Globe2 className="mr-1 inline h-3 w-3" /> runs in the browser.{' '}
            <Server className="mx-1 inline h-3 w-3" /> needs the optional Docker sandbox to run; you can still write and discuss the code.
          </p>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <legend className="label">Length</legend>
            <div className="grid grid-cols-4 gap-1.5">
              {DURATIONS.map((d) => (
                <button key={d} type="button" onClick={() => setDuration(d)} aria-pressed={duration === d}
                  className={cn('rounded-lg border py-2 text-sm font-medium transition', duration === d ? 'border-primary bg-accent text-accent-foreground' : 'hover:bg-muted')}>
                  {d}m
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="when" className="label">Schedule <span className="font-normal text-muted-foreground">(optional)</span></label>
            <input id="when" type="datetime-local" className="input" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
          </div>
        </div>

        <div>
          <label htmlFor="title" className="label">Title <span className="font-normal text-muted-foreground">(optional)</span></label>
          <input id="title" className="input" maxLength={200} placeholder={selected?.title ?? 'e.g. Backend engineer, round 2'} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>

        <button type="submit" className="btn-primary w-full py-2.5" disabled={create.isPending}>
          {create.isPending ? <Spinner /> : 'Create interview'}
        </button>
      </form>
    </div>
  );
}
