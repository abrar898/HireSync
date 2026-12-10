import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Clock, Play, Search, X } from 'lucide-react';
import { questionsApi } from '@/lib/api';
import { canHost, useAuthStore } from '@/stores/authStore';
import { cn, languageLabel } from '@/lib/utils';
import type { Question } from '@/types';
import { DifficultyBadge, EmptyState, PageHeader, PageSpinner } from '@/components/ui';
import { Markdownish } from '@/components/Markdownish';

const LEVELS = ['all', 'easy', 'medium', 'hard'];

function QuestionDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const user = useAuthStore((s) => s.user);
  const [lang, setLang] = useState('javascript');
  const { data: q, isLoading } = useQuery({
    queryKey: ['question', id],
    queryFn: () => questionsApi.get(id),
    select: (res) => res.data.question as Question,
  });
  const languages = Object.keys(q?.starterCode ?? {});

  useEffect(() => {
    if (languages.length && !languages.includes(lang)) setLang(languages[0]);
  }, [languages, lang]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-3 border-b p-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{q?.title ?? '…'}</h2>
          {q && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <DifficultyBadge difficulty={q.difficulty} />
              {q.tags.map((t) => <span key={t} className="badge bg-muted text-muted-foreground">{t}</span>)}
            </div>
          )}
        </div>
        <button type="button" onClick={onClose} className="btn-ghost btn-icon -mr-2 -mt-1" aria-label="Close question"><X className="h-5 w-5" /></button>
      </div>
      {isLoading || !q ? (
        <PageSpinner />
      ) : (
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {q.description && <Markdownish text={q.description} />}
          {languages.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1">
                {languages.map((l) => (
                  <button key={l} type="button" onClick={() => setLang(l)} className={cn('rounded-md px-2.5 py-1 text-xs font-medium', lang === l ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
                    {languageLabel(l)}
                  </button>
                ))}
              </div>
              <pre className="overflow-x-auto rounded-lg bg-[#11131f] p-4 font-mono text-xs leading-relaxed text-slate-200">{q.starterCode?.[lang]}</pre>
            </div>
          )}
          {!!q.tests?.length && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Test cases</h3>
              <div className="space-y-2">
                {q.tests.filter((t) => !t.hidden).map((t, i) => (
                  <div key={i} className="grid gap-2 rounded-lg border p-3 font-mono text-xs sm:grid-cols-2">
                    <div><span className="text-muted-foreground">input </span>{t.stdin || '—'}</div>
                    <div><span className="text-muted-foreground">expected </span>{t.expectedStdout}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {canHost(user?.role) && q && (
        <div className="border-t p-4">
          <Link to={`/sessions/new?question=${q.id}`} className="btn-primary w-full"><Play className="h-4 w-4" /> Start an interview with this question</Link>
        </div>
      )}
    </div>
  );
}

export function QuestionsPage() {
  const [level, setLevel] = useState('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ['questions'],
    queryFn: () => questionsApi.list({ limit: 100 }),
    select: (res) => (res.data.questions ?? []) as Question[],
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return questions
      .filter((x) => level === 'all' || x.difficulty === level)
      .filter((x) => !q || x.title.toLowerCase().includes(q) || x.tags.some((t) => t.includes(q)));
  }, [questions, level, query]);

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenId(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openId]);

  return (
    <div className="animate-fade-up">
      <PageHeader title="Question bank" description="Problems with starter code in JavaScript, TypeScript and Python." />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex rounded-lg border bg-surface p-1" role="tablist" aria-label="Difficulty">
          {LEVELS.map((l) => (
            <button key={l} type="button" role="tab" aria-selected={level === l} onClick={() => setLevel(l)}
              className={cn('rounded-md px-3 py-1.5 text-sm font-medium capitalize transition', level === l ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
              {l}
            </button>
          ))}
        </div>
        <div className="relative sm:ml-auto sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" className="input pl-9" placeholder="Search by title or tag" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search questions" />
        </div>
      </div>

      {isLoading ? (
        <PageSpinner />
      ) : visible.length === 0 ? (
        <EmptyState icon={<BookOpen className="h-5 w-5" />} title="No questions found">Try another filter.</EmptyState>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((q) => (
            <button key={q.id} type="button" onClick={() => setOpenId(q.id)} className="card group p-5 text-left transition hover:border-primary/40">
              <div className="flex items-center justify-between">
                <DifficultyBadge difficulty={q.difficulty} />
                <span className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> {q.timeEstimateMinutes} min</span>
              </div>
              <h3 className="mt-3 font-semibold group-hover:text-primary">{q.title}</h3>
              <p className="mt-1 font-mono text-xs text-muted-foreground">{q.category}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {q.tags.map((t) => <span key={t} className="badge bg-muted text-muted-foreground">{t}</span>)}
              </div>
            </button>
          ))}
        </div>
      )}

      {openId && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Question details">
          <button type="button" className="absolute inset-0 bg-black/40" onClick={() => setOpenId(null)} aria-label="Close" />
          <aside className="absolute inset-y-0 right-0 w-full max-w-xl border-l bg-surface shadow-2xl animate-fade-up">
            <QuestionDetail id={openId} onClose={() => setOpenId(null)} />
          </aside>
        </div>
      )}
    </div>
  );
}
