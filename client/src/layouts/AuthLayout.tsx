import { Outlet, Navigate } from 'react-router-dom';
import { Video } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';

export function AuthLayout() {
  const { isAuthenticated, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container relative flex min-h-screen flex-col items-center justify-center md:grid lg:max-w-none lg:grid-cols-2 lg:px-0">
        {/* Left side - branding */}
        <div className="relative hidden h-full flex-col bg-muted p-10 text-white lg:flex dark:border-r">
          <div className="absolute inset-0 bg-gradient-to-br from-primary to-primary/80" />
          <div className="relative z-20 flex items-center gap-2 text-lg font-medium">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20">
              <Video className="h-6 w-6" />
            </div>
            HireSync
          </div>
          <div className="relative z-20 mt-auto">
            <blockquote className="space-y-2">
              <p className="text-lg">
                "HireSync transformed our technical interview process. The real-time
                collaboration and secure code execution make remote interviews feel as
                natural as in-person sessions."
              </p>
              <footer className="text-sm text-white/80">
                — Engineering Manager, Tech Company
              </footer>
            </blockquote>
          </div>
          <div className="relative z-20 mt-8">
            <div className="flex flex-wrap gap-4 text-sm text-white/80">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-green-400" />
                Real-time collaboration
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-green-400" />
                Secure code execution
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-green-400" />
                HD video/audio
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-green-400" />
                Session recording
              </div>
            </div>
          </div>
        </div>

        {/* Right side - auth forms */}
        <div className="lg:p-8">
          <div className="mx-auto flex w-full flex-col justify-center space-y-6 sm:w-[350px]">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}
