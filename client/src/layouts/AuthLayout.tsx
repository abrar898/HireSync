import { Link, Outlet } from 'react-router-dom';
import { Logo } from '@/components/Brand';
import { ThemeToggle } from '@/components/ui';

const SNIPPET = [
  ['kw', 'function '],
  ['fn', 'twoSum'],
  ['p', '(nums, target) {\n'],
  ['kw', '  const '],
  ['p', 'seen = '],
  ['kw', 'new '],
  ['fn', 'Map'],
  ['p', '();\n'],
  ['kw', '  for '],
  ['p', '(let i = 0; i < nums.length; i++) {\n'],
  ['kw', '    if '],
  ['p', '(seen.'],
  ['fn', 'has'],
  ['p', '(target - nums[i]))\n'],
  ['kw', '      return '],
  ['p', '[seen.'],
  ['fn', 'get'],
  ['p', '(target - nums[i]), i];\n    seen.'],
  ['fn', 'set'],
  ['p', '(nums[i], i);\n  }\n}'],
] as const;

const COLORS = { kw: 'text-violet-300', fn: 'text-amber-300', p: 'text-slate-200' };

export function AuthLayout() {
  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-[1fr_1.05fr]">
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link to="/" className="btn-ghost btn-sm">Home</Link>
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10 animate-fade-up">
          <Outlet />
        </div>
      </main>

      <aside className="relative hidden overflow-hidden bg-[#0d0f1a] lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-indigo-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="relative max-w-lg">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-indigo-300">Live coding interviews</p>
          <h2 className="mt-4 text-4xl font-bold leading-tight text-white xl:text-5xl">Interview the way engineers actually work.</h2>
          <div className="mt-10 overflow-hidden rounded-xl border border-white/10 bg-[#161a2b] shadow-2xl">
            <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
              <span className="ml-2 font-mono text-xs text-slate-400">main.js</span>
              <span className="ml-auto flex items-center gap-1.5 text-xs text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Alex is typing
              </span>
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed">
              {SNIPPET.map(([kind, text], i) => (
                <span key={i} className={COLORS[kind]}>{text}</span>
              ))}
              <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-blink bg-amber-300" />
            </pre>
            <div className="border-t border-white/10 bg-black/20 px-5 py-3 font-mono text-xs text-emerald-300">
              ▶ [0, 1] <span className="text-slate-500">· 3 ms</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
