import { getCurrentUser } from '@/lib/session';
import ResendVerification from './ResendVerification';

/** A slim strip under the header for accounts that haven't confirmed their email yet. */
export default async function VerifyBanner() {
  const user = await getCurrentUser();
  if (!user || user.emailVerified) return null;
  return (
    <div className="verifybar" role="region" aria-label="Confirm your email">
      <div className="wrap">
        <span>
          <b>Confirm your email</b> to post, comment, vote, join challenges and share playlists. We sent a
          link to <b>{user.email}</b>.
        </span>
        <ResendVerification compact />
      </div>
    </div>
  );
}
