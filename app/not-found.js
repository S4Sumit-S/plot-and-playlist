import Link from 'next/link';
import Icon from '@/components/Icon';

export default function NotFound() {
  return (
    <div className="wrap">
      <div className="panel coming">
        <span className="phase">404</span>
        <h2>This page wandered off the shelf</h2>
        <p>We couldn’t find what you were looking for.</p>
        <div style={{ marginTop: 22 }}>
          <Link className="btn btn-p" href="/">
            <Icon name="home" /> Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
