import { ReactNode } from 'react';

interface SessionLayoutProps {
  children: ReactNode;
}

export function SessionLayout({ children }: SessionLayoutProps) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      {children}
    </div>
  );
}
