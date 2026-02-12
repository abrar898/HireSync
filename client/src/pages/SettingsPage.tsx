import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/authStore';
import { usersApi } from '@/lib/api';

const profileSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  timezone: z.string(),
});

type ProfileForm = z.infer<typeof profileSchema>;

const timezones = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Singapore',
  'Australia/Sydney',
  'Pacific/Auckland',
];

export function SettingsPage() {
  const { user, setUser } = useAuthStore();
  const [activeTab, setActiveTab] = useState('profile');

  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || '',
      timezone: user?.timezone || 'America/New_York',
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: ProfileForm) => usersApi.update(data),
    onSuccess: (response) => {
      setUser({ ...user!, ...response.data.user });
      toast.success('Profile updated');
    },
    onError: () => {
      toast.error('Failed to update profile');
    },
  });

  const onSubmit = (data: ProfileForm) => {
    updateMutation.mutate(data);
  };

  return (
    <div className="p-6">
      <h1 className="mb-6 text-2xl font-bold">Settings</h1>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Sidebar */}
        <div className="w-full lg:w-48">
          <nav className="flex flex-row gap-1 lg:flex-col">
            {[
              { id: 'profile', label: 'Profile' },
              { id: 'notifications', label: 'Notifications' },
              { id: 'security', label: 'Security' },
              { id: 'appearance', label: 'Appearance' },
            ].map((tab) => (
              <button
                key={tab.id}
                className={`rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent'
                }`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Content */}
        <div className="flex-1">
          {activeTab === 'profile' && (
            <div className="card p-6">
              <h2 className="mb-4 text-lg font-semibold">Profile Settings</h2>

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="email" className="text-sm font-medium">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    className="input"
                    value={user?.email || ''}
                    disabled
                  />
                  <p className="text-xs text-muted-foreground">
                    Email cannot be changed
                  </p>
                </div>

                <div className="space-y-2">
                  <label htmlFor="name" className="text-sm font-medium">
                    Name
                  </label>
                  <input
                    id="name"
                    type="text"
                    className="input"
                    {...register('name')}
                  />
                  {errors.name && (
                    <p className="text-sm text-destructive">
                      {errors.name.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label htmlFor="timezone" className="text-sm font-medium">
                    Timezone
                  </label>
                  <select id="timezone" className="input" {...register('timezone')}>
                    {timezones.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={!isDirty || updateMutation.isPending}
                >
                  {updateMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Save Changes
                </button>
              </form>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="card p-6">
              <h2 className="mb-4 text-lg font-semibold">Notification Settings</h2>
              <div className="space-y-4">
                <label className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">Email Notifications</p>
                    <p className="text-sm text-muted-foreground">
                      Receive email notifications for session invites
                    </p>
                  </div>
                  <input type="checkbox" className="h-4 w-4" defaultChecked />
                </label>
                <label className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">Session Reminders</p>
                    <p className="text-sm text-muted-foreground">
                      Get reminded 15 minutes before scheduled sessions
                    </p>
                  </div>
                  <input type="checkbox" className="h-4 w-4" defaultChecked />
                </label>
                <label className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">Score Notifications</p>
                    <p className="text-sm text-muted-foreground">
                      Be notified when scores are submitted
                    </p>
                  </div>
                  <input type="checkbox" className="h-4 w-4" defaultChecked />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="card p-6">
              <h2 className="mb-4 text-lg font-semibold">Security Settings</h2>
              <div className="space-y-4">
                <div>
                  <h3 className="font-medium">Change Password</h3>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Update your password to keep your account secure
                  </p>
                  <button className="btn-outline">Change Password</button>
                </div>
                <hr />
                <div>
                  <h3 className="font-medium">Two-Factor Authentication</h3>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Add an extra layer of security to your account
                  </p>
                  <button className="btn-outline">Enable 2FA</button>
                </div>
                <hr />
                <div>
                  <h3 className="font-medium">Active Sessions</h3>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Manage devices where you're logged in
                  </p>
                  <button className="btn-outline">View Sessions</button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="card p-6">
              <h2 className="mb-4 text-lg font-semibold">Appearance Settings</h2>
              <div className="space-y-4">
                <div>
                  <h3 className="font-medium">Theme</h3>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Choose your preferred color theme
                  </p>
                  <div className="flex gap-3">
                    <button className="btn-outline">Light</button>
                    <button className="btn-outline">Dark</button>
                    <button className="btn-outline">System</button>
                  </div>
                </div>
                <hr />
                <div>
                  <h3 className="font-medium">Editor Font Size</h3>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Adjust the font size in the code editor
                  </p>
                  <select className="input w-40">
                    <option value="12">12px</option>
                    <option value="14">14px</option>
                    <option value="16">16px</option>
                    <option value="18">18px</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
