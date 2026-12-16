import AuthShell from '@/components/auth/AuthShell';
import ForgotForm from '@/components/auth/ForgotForm';

export const metadata = { title: 'Forgot your password?' };

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <h2>Forgot your password?</h2>
      <p className="authlead">
        Enter the email you signed up with and we’ll send you a link to choose a new one. This also works for
        accounts that don’t have a password yet.
      </p>
      <ForgotForm />
    </AuthShell>
  );
}
