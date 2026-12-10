import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Editor, { type OnMount } from '@monaco-editor/react';
import {
  ArrowLeft, BookOpen, Code2, Copy, Loader2, MessageSquare, Mic, MicOff, Play, Send, Square, Video, VideoOff, WifiOff,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiError, sessionsApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useTheme } from '@/lib/theme';
import { useRoom } from '@/hooks/useRoom';
import { runCode, BROWSER_LANGUAGES } from '@/lib/runner';
import { cn, copyToClipboard, formatDuration, inviteLink, languageLabel } from '@/lib/utils';
import { refId, type ChatMessage, type Question, type RunResult, type Session } from '@/types';
import { Avatar, DifficultyBadge, PageSpinner, StateBadge, ThemeToggle } from '@/components/ui';
import { Markdownish } from '@/components/Markdownish';

type Monaco = Parameters<OnMount>[1];
type CodeEditor = Parameters<OnMount>[0];
type Tab = 'problem' | 'code' | 'call' | 'chat';

/* ------------------------------------------------------------------ video */

function VideoTile({ stream, name, muted, self, micOn }: { stream: MediaStream | null; name: string; muted?: boolean; self?: boolean; micOn?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [hasVideo, setHasVideo] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (el && el.srcObject !== stream) el.srcObject = stream;
    const track = stream?.getVideoTracks()[0];
    const update = () => setHasVideo(!!track && track.readyState === 'live' && !track.muted);
    update();
    track?.addEventListener('mute', update);
    track?.addEventListener('unmute', update);
    track?.addEventListener('ended', update);
    stream?.addEventListener('addtrack', update);
    return () => {
      track?.removeEventListener('mute', update);
      track?.removeEventListener('unmute', update);
      track?.removeEventListener('ended', update);
      stream?.removeEventListener('addtrack', update);
    };
  }, [stream]);

  return (
    <div className="relative aspect-video overflow-hidden rounded-lg bg-[#161a2b]">
      <video ref={ref} autoPlay playsInline muted={muted} className={cn('h-full w-full object-cover', self && '-scale-x-100', !hasVideo && 'invisible')} />
      {!hasVideo && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Avatar name={name} className="h-12 w-12 text-sm" />
        </div>
      )}
      <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white">
        {self && (micOn ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3 text-rose-300" />)}
        {name}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------- chat */

function ChatPanel({ chat, selfId, typing, onSend, onTyping, disabled }: {
  chat: ChatMessage[]; selfId: string; typing: string | null; onSend: (m: string) => void; onTyping: () => void; disabled?: boolean;
}) {
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [chat.length, typing]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const msg = text.trim();
    if (!msg) return;
    onSend(msg);
    setText('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
        {chat.length === 0 && <p className="px-2 py-6 text-center text-xs text-muted-foreground">Messages stay with this interview.</p>}
        {chat.map((m) => {
          const mine = m.userId === selfId;
          return (
            <div key={m.id} className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
              {!mine && <span className="mb-0.5 px-1 text-[11px] font-medium text-muted-foreground">{m.name}</span>}
              <p className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-sm', mine ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm bg-muted')}>
                {m.message}
              </p>
            </div>
          );
        })}
        {typing && <p className="px-1 text-xs italic text-muted-foreground">{typing} is typing…</p>}
        <div ref={endRef} />
      </div>
      <form onSubmit={submit} className="flex gap-2 border-t p-2">
        <input
          className="input"
          placeholder={disabled ? 'Interview has ended' : 'Message'}
          value={text}
          maxLength={2000}
          disabled={disabled}
          onChange={(e) => {
            setText(e.target.value);
            onTyping();
          }}
          aria-label="Chat message"
        />
        <button type="submit" className="btn-primary btn-icon shrink-0" disabled={disabled || !text.trim()} aria-label="Send message">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

/* --------------------------------------------------------------- problem */

function ProblemPanel({ question }: { question: Question | null }) {
  if (!question) {
    return (
      <div className="p-5 text-sm text-muted-foreground">
        <h2 className="text-base font-semibold text-foreground">Open-ended interview</h2>
        <p className="mt-2">There's no question attached. Use the editor and chat to set the problem.</p>
      </div>
    );
  }
  return (
    <div className="space-y-5 p-5">
      <div>
        <h2 className="text-lg font-bold">{question.title}</h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <DifficultyBadge difficulty={question.difficulty} />
          {question.tags?.map((t) => <span key={t} className="badge bg-muted text-muted-foreground">{t}</span>)}
        </div>
      </div>
      {question.description && <Markdownish text={question.description} />}
      {!!question.tests?.length && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Examples</h3>
          <div className="space-y-2">
            {question.tests.map((t, i) => (
              <div key={i} className="rounded-lg border bg-muted/40 p-3 font-mono text-xs">
                {t.stdin && <div className="break-all"><span className="text-muted-foreground">in  </span>{t.stdin}</div>}
                <div className="break-all"><span className="text-muted-foreground">out </span>{t.expectedStdout}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- output */

function Output({ output, running }: { output: { by: string; result: RunResult | null } | null; running: string | null }) {
  if (running) {
    return (
      <div className="flex items-center gap-2 p-3 font-mono text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> {running}
      </div>
    );
  }
  if (!output) {
    return <p className="p-3 font-mono text-xs text-muted-foreground">Press Run (or <span className="kbd">Ctrl</span> <span className="kbd">Enter</span>) to execute the code. Both of you see the output.</p>;
  }
  if (!output.result) {
    return (
      <div className="flex items-center gap-2 p-3 font-mono text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> {output.by} is running the code…
      </div>
    );
  }
  const r = output.result;
  return (
    <div className="p-3 font-mono text-xs leading-relaxed">
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 text-muted-foreground">
        <span className={r.status === 'completed' ? 'text-success' : 'text-destructive'}>
          {r.status === 'timeout' ? 'Timed out' : r.exitCode === 0 ? 'Finished' : `Exited with ${r.exitCode}`}
        </span>
        <span>{r.executionTimeMs} ms</span>
        <span>run by {output.by}</span>
      </div>
      {r.stdout && <pre className="whitespace-pre-wrap break-words">{r.stdout}</pre>}
      {r.stderr && <pre className="whitespace-pre-wrap break-words text-destructive">{r.stderr}</pre>}
      {!r.stdout && !r.stderr && <p className="text-muted-foreground">No output.</p>}
    </div>
  );
}

/* ------------------------------------------------------------------- page */

export function SessionPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, accessToken } = useAuthStore();
  const { theme } = useTheme();
  const [tab, setTab] = useState<Tab>('code');
  const [running, setRunning] = useState<string | null>(null);
  const [output, setOutput] = useState<{ by: string; result: RunResult | null } | null>(null);
  const [seenChat, setSeenChat] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [busyState, setBusyState] = useState(false);

  const editorRef = useRef<CodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const applyingRemote = useRef(false);
  const decorations = useRef<string[]>([]);
  const sendTimer = useRef<ReturnType<typeof setTimeout>>();
  const cursorTimer = useRef<ReturnType<typeof setTimeout>>();

  const { data: session, isLoading, error: loadError } = useQuery({
    queryKey: ['session', sessionId],
    queryFn: () => sessionsApi.get(sessionId),
    select: (res) => res.data.session as Session,
    retry: false,
  });

  const applyRemote = useCallback((path: string, content: string) => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model || path !== activePathRef.current || model.getValue() === content) return;
    const selection = editor.getSelection();
    applyingRemote.current = true;
    editor.executeEdits('remote', [{ range: model.getFullModelRange(), text: content, forceMoveMarkers: true }]);
    if (selection) editor.setSelection(selection);
    applyingRemote.current = false;
  }, []);

  const room = useRoom({ sessionId, token: accessToken ?? '', selfId: user?.id ?? '', onRemoteEdit: applyRemote });
  const file = room.files[0];
  const activePathRef = useRef<string | undefined>(file?.path);
  activePathRef.current = file?.path;

  const isHost = refId(session?.hostUserId) === user?.id;
  const state = room.state ?? session?.state;
  const ended = state === 'completed' || state === 'cancelled';
  const language = session?.language ?? 'javascript';
  const question = session?.questionId && typeof session.questionId === 'object' ? session.questionId : null;
  const others = room.presence.filter((p) => p.userId !== user?.id);
  const unread = Math.max(0, room.chat.length - seenChat);

  // Keep the session (startedAt etc.) fresh when the host starts or ends it.
  useEffect(() => {
    if (room.state) void queryClient.invalidateQueries({ queryKey: ['session', sessionId] });
  }, [room.state, queryClient, sessionId]);

  useEffect(() => {
    if (state !== 'live') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [state]);

  useEffect(() => {
    if (room.remoteRun) setOutput({ by: room.remoteRun.name, result: room.remoteRun.result });
  }, [room.remoteRun]);

  const selfStream = useMemo(() => (room.cam ? new MediaStream([room.cam]) : null), [room.cam]);

  useEffect(() => {
    if (tab === 'chat') setSeenChat(room.chat.length);
  }, [tab, room.chat.length]);

  // Remote cursors as editor decorations.
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    decorations.current = editor.deltaDecorations(
      decorations.current,
      Object.values(room.cursors).map((c) => ({
        range: new monaco.Range(c.line, c.column, c.line, c.column),
        options: { className: 'remote-cursor', after: { content: c.name.split(' ')[0], inlineClassName: 'remote-cursor-label' } },
      }))
    );
  }, [room.cursors]);

  const run = useCallback(async () => {
    const editor = editorRef.current;
    if (!editor || running) return;
    setTab('code');
    setRunning('Running…');
    room.announceRun();
    const result = await runCode(language, editor.getValue(), setRunning);
    setRunning(null);
    setOutput({ by: 'you', result });
    room.shareRun(result);
  }, [language, running, room]);
  const runRef = useRef(run);
  runRef.current = run;

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => void runRef.current());
    editor.onDidChangeCursorPosition((e) => {
      if (applyingRemote.current) return;
      clearTimeout(cursorTimer.current);
      cursorTimer.current = setTimeout(() => room.sendCursor(activePathRef.current ?? '', e.position.lineNumber, e.position.column), 120);
    });
  };

  const onChange = (value?: string) => {
    if (applyingRemote.current || value === undefined || !file) return;
    // Trailing throttle: at most ~12 updates a second, always sending the latest text.
    if (sendTimer.current) return;
    sendTimer.current = setTimeout(() => {
      sendTimer.current = undefined;
      const latest = editorRef.current?.getValue();
      if (latest !== undefined) room.sendEdit(file.path, latest);
    }, 80);
  };

  const changeState = async (next: 'live' | 'completed') => {
    if (next === 'completed' && !window.confirm('End the interview for everyone? The code is saved and the room becomes read-only.')) return;
    setBusyState(true);
    try {
      if (next === 'live' && state === 'scheduled') await sessionsApi.setState(sessionId, 'waiting');
      await sessionsApi.setState(sessionId, next);
      room.setState(next);
      toast.success(next === 'live' ? 'Interview started' : 'Interview ended');
    } catch (err) {
      toast.error(apiError(err, 'Could not update the interview'));
    } finally {
      setBusyState(false);
    }
  };

  const copyInvite = async () => {
    if (session && (await copyToClipboard(inviteLink(session.inviteToken)))) toast.success('Invite link copied');
  };

  const elapsed = useMemo(() => {
    if (!session?.startedAt) return null;
    const end = ended && session.endedAt ? new Date(session.endedAt).getTime() : now;
    return formatDuration(Math.max(0, (end - new Date(session.startedAt).getTime()) / 1000));
  }, [session?.startedAt, session?.endedAt, ended, now]);

  if (isLoading) return <PageSpinner />;
  if (loadError || !session) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center px-4 text-center">
        <h1 className="text-xl font-semibold">Can't open this interview</h1>
        <p className="mt-2 text-sm text-muted-foreground">{apiError(loadError, 'It may have been removed, or you are not part of it.')}</p>
        <Link to="/dashboard" className="btn-primary mt-5">Back to dashboard</Link>
      </div>
    );
  }

  const canRun = BROWSER_LANGUAGES.includes(language);
  const call = (
    <div className="space-y-2 p-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
        <VideoTile stream={selfStream} name="You" muted self micOn={!!room.mic} />
        {others.map((p) => <VideoTile key={p.userId} stream={room.streams[p.userId] ?? null} name={p.name} />)}
        {others.length === 0 && (
          <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
            {isHost ? 'Waiting for the candidate to join' : 'Waiting for the interviewer'}
          </div>
        )}
      </div>
      <div className="flex items-center justify-center gap-2 pt-1">
        <button type="button" onClick={() => void room.toggle('audio')} aria-pressed={!!room.mic} className={cn('btn-icon btn rounded-full', room.mic ? 'btn-secondary' : 'bg-rose-500/15 text-rose-600 hover:bg-rose-500/25 dark:text-rose-300')} aria-label={room.mic ? 'Mute microphone' : 'Turn on microphone'}>
          {room.mic ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
        </button>
        <button type="button" onClick={() => void room.toggle('video')} aria-pressed={!!room.cam} className={cn('btn-icon btn rounded-full', room.cam ? 'btn-secondary' : 'bg-rose-500/15 text-rose-600 hover:bg-rose-500/25 dark:text-rose-300')} aria-label={room.cam ? 'Turn off camera' : 'Turn on camera'}>
          {room.cam ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );

  const chatPanel = (
    <ChatPanel chat={room.chat} selfId={user?.id ?? ''} typing={room.typing} onSend={room.sendChat} onTyping={room.sendTyping} disabled={ended} />
  );

  const editorPane = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b bg-surface px-3">
        <Code2 className="h-4 w-4 text-muted-foreground" />
        <span className="font-mono text-xs">{file?.path ?? '…'}</span>
        <span className="hidden text-xs text-muted-foreground sm:inline">· {languageLabel(language)}</span>
        <div className="ml-auto flex items-center gap-2">
          {!canRun && <span className="hidden text-xs text-muted-foreground md:inline">Runs with the sandbox service only</span>}
          <button type="button" onClick={() => void run()} disabled={!!running || ended || !room.joined} className="btn-primary btn-sm" title="Run (Ctrl+Enter)">
            {running ? <Square className="h-3 w-3" /> : <Play className="h-3.5 w-3.5" />} {running ? 'Running' : 'Run'}
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        {room.joined && file ? (
          <Editor
            height="100%"
            language={language === 'cpp' ? 'cpp' : language}
            defaultValue={file.content}
            onMount={onMount}
            onChange={onChange}
            theme={theme === 'dark' ? 'vs-dark' : 'light'}
            loading={<Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
            options={{
              readOnly: ended,
              fontSize: 14,
              fontFamily: "'JetBrains Mono', ui-monospace, monospace",
              fontLigatures: true,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              wordWrap: 'on',
              padding: { top: 12 },
              renderLineHighlight: 'line',
              smoothScrolling: true,
            }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {room.error ? room.error : <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Connecting to the room…</>}
          </div>
        )}
      </div>
      <div className="h-40 shrink-0 overflow-y-auto border-t bg-surface lg:h-48" aria-live="polite" aria-label="Program output">
        <Output output={output} running={running} />
      </div>
    </div>
  );

  const TABS: Array<{ id: Tab; label: string; icon: typeof Code2; badge?: number }> = [
    { id: 'problem', label: 'Problem', icon: BookOpen },
    { id: 'code', label: 'Code', icon: Code2 },
    { id: 'call', label: 'Call', icon: Video },
    { id: 'chat', label: 'Chat', icon: MessageSquare, badge: unread },
  ];

  return (
    <div className="flex h-[100dvh] flex-col bg-background">
      {/* Header */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-surface px-2 sm:gap-3 sm:px-4">
        <button type="button" onClick={() => navigate('/sessions')} className="btn-ghost btn-icon" aria-label="Back to interviews">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-sm font-semibold sm:text-base">{session.title}</h1>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <StateBadge state={state ?? 'waiting'} />
            {elapsed && <span className="font-mono">{elapsed}</span>}
            {room.connection !== 'connected' && (
              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400"><WifiOff className="h-3 w-3" /> Reconnecting</span>
            )}
          </div>
        </div>
        <div className="hidden -space-x-2 sm:flex" aria-label="People in the room">
          {room.presence.map((p) => (
            <span key={p.userId} title={`${p.name} (${p.role === 'host' ? 'interviewer' : 'candidate'})`} className="rounded-full ring-2 ring-surface">
              <Avatar name={p.name} className="h-7 w-7 text-[10px]" />
            </span>
          ))}
        </div>
        {isHost && !ended && (
          <button type="button" onClick={copyInvite} className="btn-ghost btn-icon" aria-label="Copy invite link" title="Copy invite link">
            <Copy className="h-4 w-4" />
          </button>
        )}
        <ThemeToggle className="hidden sm:inline-flex" />
        {isHost && !ended && (state === 'live' || state === 'paused' ? (
          <button type="button" onClick={() => changeState('completed')} disabled={busyState} className="btn-destructive btn-sm">End</button>
        ) : (
          <button type="button" onClick={() => changeState('live')} disabled={busyState} className="btn-primary btn-sm">Start</button>
        ))}
      </header>

      {ended && (
        <div className="shrink-0 border-b bg-muted px-4 py-2 text-center text-xs text-muted-foreground">
          This interview has ended. The code and chat are read-only.
        </div>
      )}
      {!ended && !isHost && state !== 'live' && room.joined && (
        <div className="shrink-0 border-b bg-accent px-4 py-2 text-center text-xs text-accent-foreground">
          The interviewer hasn't started yet. You can read the problem and warm up in the editor.
        </div>
      )}

      {/* One tree for every size: three columns on desktop, one panel at a time below lg. */}
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(260px,320px)_1fr_300px] xl:grid-cols-[360px_1fr_320px]">
        <aside className={cn('h-full min-h-0 overflow-y-auto bg-surface lg:block lg:border-r', tab === 'problem' ? 'block' : 'hidden')}>
          <ProblemPanel question={question} />
        </aside>
        <section className={cn('h-full min-h-0 lg:block', tab === 'code' ? 'block' : 'hidden')}>{editorPane}</section>
        <aside className={cn('h-full min-h-0 flex-col bg-surface lg:flex lg:border-l', tab === 'call' || tab === 'chat' ? 'flex' : 'hidden')}>
          <div className={cn('shrink-0 overflow-y-auto lg:block lg:border-b', tab === 'call' ? 'block' : 'hidden')}>{call}</div>
          <div className={cn('min-h-0 flex-1 lg:block', tab === 'chat' ? 'block' : 'hidden')}>{chatPanel}</div>
        </aside>
      </div>

      <nav className="grid shrink-0 grid-cols-4 border-t bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Room panels">
          {TABS.map(({ id, label, icon: Icon, badge }) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={cn('relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium', tab === id ? 'text-primary' : 'text-muted-foreground')}>
              <Icon className="h-5 w-5" />
              {label}
              {!!badge && <span className="absolute right-[calc(50%-18px)] top-1 min-w-4 rounded-full bg-primary px-1 text-[10px] text-primary-foreground">{badge}</span>}
            </button>
          ))}
      </nav>
    </div>
  );
}
