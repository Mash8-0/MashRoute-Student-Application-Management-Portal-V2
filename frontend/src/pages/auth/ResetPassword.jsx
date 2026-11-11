import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { authAPI } from '../../api/endpoints';
import { Button } from '../../components/ui/button';
import { PasswordInput } from '../../components/ui/PasswordInput';
import Field from '../../components/ui/Field';

const schema = z.object({
  password: z.string().min(8, 'Use at least 8 characters').regex(/[A-Z]/, 'Add an uppercase letter').regex(/[a-z]/, 'Add a lowercase letter').regex(/[0-9]/, 'Add a number').regex(/[@$!%*?&]/, 'Add a special character (@ $ ! % * ? &)'),
  confirmPassword: z.string().min(1, 'Repeat the new password'),
}).refine((value) => value.password === value.confirmPassword, { message: 'The two passwords do not match', path: ['confirmPassword'] });

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token');
  const [failure, setFailure] = useState(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { password: '', confirmPassword: '' } });

  const onSubmit = async ({ password }) => {
    setFailure(null);
    try { await authAPI.resetPassword({ token, password }); navigate('/login?reset=success', { replace: true }); }
    catch (error) {
      const status = error.response?.status;
      setFailure({ expired: status === 400, text: !error.response ? 'MashRoute could not be reached. Check your connection, then try again.'
        : status === 400 ? 'This reset link is invalid or has expired.' : 'The password could not be reset. Try again in a moment.' });
    }
  };

  if (!token) return <div className="space-y-4">
    <h1 className="text-2xl font-bold tracking-tight">This reset link is incomplete</h1>
    <p className="text-sm text-muted-foreground">Open the link from your email again, or request a new one.</p>
    <Button asChild><Link to="/forgot-password">Request a new link</Link></Button>
  </div>;

  return <div className="space-y-6">
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted-foreground">Use at least 8 characters with upper and lower case, a number and a special character.</p>
    </div>
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <Field label="New password" error={errors.password?.message}>{(a11y) => <PasswordInput {...a11y} {...register('password')} autoComplete="new-password" className="h-11" />}</Field>
      <Field label="Confirm new password" error={errors.confirmPassword?.message}>{(a11y) => <PasswordInput {...a11y} {...register('confirmPassword')} autoComplete="new-password" className="h-11" />}</Field>
      {failure && <div role="alert" className="space-y-2 rounded-lg border border-red-500/40 bg-red-500/5 px-3 py-3 text-sm">
        <p className="flex items-start gap-2 font-medium text-red-700 dark:text-red-300"><AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{failure.text}</p>
        {failure.expired && <p className="pl-6"><Link to="/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline dark:text-indigo-300">Request a new reset link</Link></p>}
      </div>}
      <Button type="submit" loading={isSubmitting} loadingText="Saving…" className="h-11 w-full text-[15px]">Reset password</Button>
    </form>
  </div>;
}
