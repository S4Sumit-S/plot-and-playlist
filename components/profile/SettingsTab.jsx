import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import { getGoal } from '@/services/profiles';
import { uploadPhoto, deletePhoto, saveGoal, removeAccount } from '@/app/u/actions';
import ProfileForm from './ProfileForm';
import DeleteAccount from './DeleteAccount';
import PasswordForm from './PasswordForm';
import PhotoForm from './PhotoForm';
import { hasPassword } from '@/services/accounts';
import ResendVerification from '@/components/auth/ResendVerification';
import { ThemeChoice } from '@/components/ThemeToggle';

export default async function SettingsTab({ user }) {
  const year = new Date().getFullYear();
  const [goal, withPassword] = await Promise.all([getGoal(user.id, year), hasPassword(user.id)]);
  return (
    <div className="pmain settings">
      <section className="panel box">
        <h2 className="h2">Edit Profile</h2>
        <ProfileForm
          user={{
            name: user.name || '',
            username: user.username,
            bio: user.bio || '',
            location: user.location || '',
            isPrivate: user.isPrivate,
          }}
        />
      </section>

      <section className="panel box" id="appearance">
        <h2 className="h2">Appearance</h2>
        <p className="muted" style={{ margin: '6px 0 14px' }}>
          Light or dark. Your choice is remembered on this device.
        </p>
        <ThemeChoice />
      </section>

      <section className="panel box" id="photo">
        <h2 className="h2">Profile Photo</h2>
        <div className="photorow">
          <Avatar name={user.name} image={user.image} username={user.username} size={96} />
          <PhotoForm action={uploadPhoto} />
          {user.image && (
            <form action={deletePhoto}>
              <button className="linkbtn" type="submit">
                Remove photo
              </button>
            </form>
          )}
        </div>
      </section>

      <section className="panel box" id="password">
        <h2 className="h2">Email &amp; Password</h2>
        <p className="muted small" style={{ marginTop: 6 }}>
          You log in with <b>{user.email}</b>.{' '}
          {user.emailVerified ? (
            <span className="okmark">✓ Confirmed</span>
          ) : (
            <span className="warnmark">Not confirmed yet</span>
          )}
        </p>
        {!user.emailVerified && (
          <div style={{ margin: '4px 0 14px' }}>
            <ResendVerification compact />
          </div>
        )}
        <PasswordForm hasPassword={withPassword} />
      </section>

      <section className="panel box" id="goal">
        <h2 className="h2">{year} Reading Goal</h2>
        <form action={saveGoal} className="goalform">
          <label>
            Books to read this year
            <input
              type="number"
              name="target"
              min="0"
              max="1000"
              defaultValue={goal?.target || ''}
              placeholder="e.g. 24"
            />
          </label>
          <button className="btn btn-p" type="submit">
            Save goal
          </button>
        </form>
        <small className="muted">Leave empty (or 0) to remove the goal. Only finished books count.</small>
      </section>

      <section className="panel box dangerzone" id="delete">
        <h2 className="h2">Delete Account</h2>
        <p className="muted">
          This permanently deletes your profile, lists, ratings, reviews and photo. It cannot be undone.
        </p>
        <DeleteAccount username={user.username} action={removeAccount} needsPassword={withPassword} />
      </section>
    </div>
  );
}
