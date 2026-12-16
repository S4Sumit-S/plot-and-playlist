import Link from 'next/link';
import { getCurrentUser } from '@/lib/session';
import HeaderClient from './HeaderClient';

export default async function Header() {
  const user = await getCurrentUser();
  return (
    <header className="top">
      <div className="top-in">
        <Link className="brand" href="/" aria-label="The Plot & Playlist home">
          <img src="/img/logo.png" alt="" />
          <span className="bt">
            <b>The Plot &amp; Playlist</b>
            <i>Where stories find their people</i>
          </span>
        </Link>
        <HeaderClient
          user={
            user ? { name: user.name, image: user.image, username: user.username, role: user.role } : null
          }
        />
      </div>
    </header>
  );
}
