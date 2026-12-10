import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Link2, Menu, MessageSquare, Mic, Play, Users, Video, X, Zap } from 'lucide-react';
import { Logo } from '@/components/Brand';
import { ThemeToggle } from '@/components/ui';
import { useAuthStore } from '@/stores/authStore';

const FEATURES = [
  { icon: Users, title: 'One editor, two people', text: 'Both of you type in the same Monaco editor. Changes show up for the other person as you type, and the code is saved as you go.' },
  { icon: Play, title: 'Run code in the browser', text: 'JavaScript, TypeScript and Python run in an isolated worker in your browser, and both of you see the output.' },
  { icon: Video, title: 'Video and audio built in', text: 'Peer-to-peer video calls. Your camera and mic stay off until you switch them on.' },
  { icon: BookOpen, title: 'Question bank', text: 'Start from a curated problem with starter code in each language, or bring your own.' },
  { icon: Link2, title: 'One invite link', text: 'Send the candidate a link. They sign in, land in the room, and the seat is theirs.' },
  { icon: MessageSquare, title: 'Chat on the side', text: 'Share hints, links and test cases without interrupting the call. The history stays with the room.' },
];

const STEPS = [
  { n: '01', title: 'Create an interview', text: 'Pick a question and a language. HireSync sets up the starter code.' },
  { n: '02', title: 'Share the invite link', text: 'The candidate joins from any modern browser. There is nothing to install.' },
  { n: '03', title: 'Code, run, talk', text: 'Work through the problem together, run it, and end the session when you’re done.' },
];

function RoomPreview() {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#11131f] text-left shadow-2xl">
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2.5">
        <span className="badge bg-emerald-500/15 text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />Live</span>
        <span className="truncate text-sm font-medium text-slate-200">Two Sum warm-up</span>
        <span className="ml-auto font-mono text-xs text-slate-400">18:42</span>
      </div>
      <div className="grid sm:grid-cols-[1fr_180px]">
        <div className="min-w-0">
          <pre className="overflow-hidden p-4 font-mono text-[12px] leading-relaxed text-slate-300 sm:text-[13px]">
<span className="text-slate-500">1 </span><span className="text-violet-300">function</span> <span className="text-amber-300">twoSum</span>(nums, target) {'{'}{'\n'}
<span className="text-slate-500">2 </span>  <span className="text-violet-300">const</span> seen = <span className="text-violet-300">new</span> <span className="text-amber-300">Map</span>();{'\n'}
<span className="text-slate-500">3 </span>  <span className="text-violet-300">for</span> (<span className="text-violet-300">let</span> i = 0; i {'<'} nums.length; i++) {'{'}{'\n'}
<span className="text-slate-500">4 </span>    <span className="text-violet-300">const</span> need = target - nums[i];<span className="relative ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-sky-400"><span className="absolute -top-4 left-0 whitespace-nowrap rounded bg-sky-500 px-1 font-sans text-[10px] text-white">Alex</span></span>{'\n'}
<span className="text-slate-500">5 </span>    <span className="text-violet-300">if</span> (seen.<span className="text-amber-300">has</span>(need)) <span className="text-violet-300">return</span> [seen.<span className="text-amber-300">get</span>(need), i];{'\n'}
<span className="text-slate-500">6 </span>    seen.<span className="text-amber-300">set</span>(nums[i], i);{'\n'}
<span className="text-slate-500">7 </span>  {'}'}{'\n'}
<span className="text-slate-500">8 </span>{'}'}
          </pre>
          <div className="border-t border-white/10 bg-black/25 px-4 py-2.5 font-mono text-xs">
            <span className="text-slate-500">Output · 2 ms</span>
            <div className="mt-1 text-emerald-300">[ 0, 1 ]{'\n'}</div>
          </div>
        </div>
        <div className="hidden flex-col gap-2 border-l border-white/10 p-2 sm:flex">
          {[
            { name: 'Sarah', bg: 'from-indigo-500/40 to-indigo-900/60' },
            { name: 'Alex', bg: 'from-sky-500/40 to-slate-900/60' },
          ].map((p) => (
            <div key={p.name} className={`relative aspect-video rounded-lg bg-gradient-to-br ${p.bg}`}>
              <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white">
                <Mic className="h-2.5 w-2.5" /> {p.name}
              </span>
            </div>
          ))}
          <div className="mt-auto rounded-lg bg-white/5 p-2 text-[11px] leading-snug text-slate-300">
            <span className="font-semibold text-indigo-300">Sarah:</span> nice, what's the complexity?
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [menu, setMenu] = useState(false);

  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex" aria-label="Sections">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#how" className="hover:text-foreground">How it works</a>
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <ThemeToggle />
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn-primary hidden sm:inline-flex">Open dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost hidden sm:inline-flex">Sign in</Link>
                <Link to="/register" className="btn-primary hidden sm:inline-flex">Get started</Link>
              </>
            )}
            <button type="button" className="btn-ghost btn-icon md:hidden" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Menu">
              {menu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menu && (
          <div className="border-t px-4 py-3 md:hidden animate-fade-up">
            <nav className="flex flex-col gap-1 text-sm" aria-label="Mobile">
              <a href="#features" onClick={() => setMenu(false)} className="rounded-lg px-3 py-2 hover:bg-muted">Features</a>
              <a href="#how" onClick={() => setMenu(false)} className="rounded-lg px-3 py-2 hover:bg-muted">How it works</a>
              {isAuthenticated ? (
                <Link to="/dashboard" className="btn-primary mt-2">Open dashboard</Link>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Link to="/login" className="btn-outline">Sign in</Link>
                  <Link to="/register" className="btn-primary">Get started</Link>
                </div>
              )}
            </nav>
          </div>
        )}
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_0%,hsl(var(--primary)/0.14),transparent)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.1fr] lg:py-24">
          <div className="animate-fade-up">
            <p className="eyebrow">Technical interviews</p>
            <h1 className="mt-4 text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">
              Pair on real code, <span className="text-primary">not a whiteboard.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base text-muted-foreground sm:text-lg">
              HireSync gives you and your candidate one shared editor, video, chat and a Run button, all in the browser. Send a link and start the interview.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to={isAuthenticated ? '/dashboard' : '/login'} className="btn-primary btn-lg">
                {isAuthenticated ? 'Open dashboard' : 'Try the live demo'} <ArrowRight className="h-4 w-4" />
              </Link>
              {!isAuthenticated && <Link to="/register" className="btn-outline btn-lg">Create a free account</Link>}
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              <Zap className="h-3.5 w-3.5 text-signal" /> Demo accounts are ready on the sign-in page. No signup needed.
            </p>
          </div>
          <div className="animate-fade-up [animation-delay:120ms]">
            <RoomPreview />
          </div>
        </div>
      </section>

      <section id="features" className="border-t bg-surface/60 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="eyebrow">Features</p>
          <h2 className="mt-3 max-w-xl text-3xl font-bold sm:text-4xl">Everything the interview needs, in one tab.</h2>
          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="bg-surface p-6 sm:p-7">
                <Icon className="h-5 w-5 text-primary" />
                <h3 className="mt-4 text-base font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="eyebrow">How it works</p>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Three steps, about a minute.</h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="border-t-2 border-primary pt-5">
                <span className="font-mono text-sm text-primary">{s.n}</span>
                <h3 className="mt-2 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl bg-[#0d0f1a] px-6 py-12 text-center sm:px-12 sm:py-16">
          <h2 className="text-3xl font-bold text-white sm:text-4xl">See it from both sides.</h2>
          <p className="mx-auto mt-3 max-w-md text-slate-300">Sign in as the interviewer in one window and the candidate in another. The demo room is already set up.</p>
          <Link to="/login" className="btn mt-8 bg-white px-6 py-3 text-base text-slate-900 hover:bg-slate-100">
            Open the demo <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6">
          <Logo />
          <p>Built with React, Node.js, Socket.IO and WebRTC.</p>
        </div>
      </footer>
    </div>
  );
}
