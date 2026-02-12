import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Copy, Check, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { sessionsApi } from '@/lib/api';
import { LANGUAGE_OPTIONS, generateInviteLink, copyToClipboard } from '@/lib/utils';

const createSessionSchema = z.object({
  language: z.string().min(1, 'Please select a language'),
  durationMin: z.number().min(15).max(180),
  scheduledAt: z.string().optional(),
});

type CreateSessionForm = z.infer<typeof createSessionSchema>;

export function SessionCreatePage() {
  const navigate = useNavigate();
  const [createdSession, setCreatedSession] = useState<{
    id: string;
    inviteToken: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateSessionForm>({
    resolver: zodResolver(createSessionSchema),
    defaultValues: {
      language: 'javascript',
      durationMin: 45,
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateSessionForm) => sessionsApi.create(data),
    onSuccess: (response) => {
      const session = response.data;
      setCreatedSession({
        id: session.session_id || session.id,
        inviteToken: session.invite_link?.split('/').pop() || session.inviteToken,
      });
      toast.success('Session created!');
    },
    onError: () => {
      toast.error('Failed to create session');
    },
  });

  const onSubmit = (data: CreateSessionForm) => {
    createMutation.mutate(data);
  };

  const handleCopyLink = async () => {
    if (createdSession) {
      await copyToClipboard(generateInviteLink(createdSession.inviteToken));
      setCopied(true);
      toast.success('Link copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (createdSession) {
    return (
      <div className="p-6">
        <div className="mx-auto max-w-lg">
          <div className="card p-6">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-green-600 dark:bg-green-900 dark:text-green-300">
                <Check className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-semibold">Session Created</h2>
              <p className="mt-2 text-muted-foreground">
                Share the invite link with your candidate
              </p>
            </div>

            <div className="mb-6">
              <label className="mb-2 block text-sm font-medium">Invite Link</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  className="input flex-1"
                  value={generateInviteLink(createdSession.inviteToken)}
                />
                <button
                  className="btn-outline btn-icon"
                  onClick={handleCopyLink}
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-green-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                className="btn-outline flex-1"
                onClick={() => navigate('/sessions')}
              >
                View Sessions
              </button>
              <button
                className="btn-primary flex-1"
                onClick={() => navigate(`/session/${createdSession.id}`)}
              >
                Start Session
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <button
        className="btn-ghost mb-6 -ml-2"
        onClick={() => navigate('/sessions')}
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Sessions
      </button>

      <div className="mx-auto max-w-lg">
        <h1 className="mb-6 text-2xl font-bold">Create Interview Session</h1>

        <form onSubmit={handleSubmit(onSubmit)} className="card space-y-6 p-6">
          <div className="space-y-2">
            <label htmlFor="language" className="text-sm font-medium">
              Programming Language
            </label>
            <select id="language" className="input" {...register('language')}>
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
            {errors.language && (
              <p className="text-sm text-destructive">{errors.language.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="durationMin" className="text-sm font-medium">
              Duration (minutes)
            </label>
            <select
              id="durationMin"
              className="input"
              {...register('durationMin', { valueAsNumber: true })}
            >
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={45}>45 minutes</option>
              <option value={60}>60 minutes</option>
              <option value={90}>90 minutes</option>
              <option value={120}>120 minutes</option>
            </select>
            {errors.durationMin && (
              <p className="text-sm text-destructive">
                {errors.durationMin.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="scheduledAt" className="text-sm font-medium">
              Schedule For (optional)
            </label>
            <input
              id="scheduledAt"
              type="datetime-local"
              className="input"
              {...register('scheduledAt')}
            />
            <p className="text-xs text-muted-foreground">
              Leave empty to start immediately
            </p>
          </div>

          <button
            type="submit"
            className="btn-primary w-full"
            disabled={createMutation.isPending}
          >
            {createMutation.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Create Session
          </button>
        </form>
      </div>
    </div>
  );
}
