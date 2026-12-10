import { Link } from 'react-router-dom';
import { Logo } from '@/components/Brand';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-4 text-center">
      <Logo className="mb-10" />
      <p className="font-mono text-sm text-primary">404</p>
      <h1 className="mt-2 text-3xl font-bold">This page doesn't exist</h1>
      <p className="mt-2 text-muted-foreground">The link may be broken, or the page has moved.</p>
      <Link to="/" className="btn-primary mt-6">Back to home</Link>
    </div>
  );
}
