import Link from 'next/link';
import Icon from './Icon';

/** Placeholder for sections that are built in later phases. */
export default function ComingSoon({ icon, title, accent, sub, image, phase, children }) {
  return (
    <>
      <section className="hero phero" style={{ minHeight: 260 }}>
        {image && <div className="bg" style={{ backgroundImage: `url(/img/${image})` }} />}
        <div className="in" style={{ padding: '40px 40px 70px 120px' }}>
          <h1 style={{ fontSize: 60 }}>
            <Icon name={icon} />
            <span>
              {title} {accent && <span className="uline accent">{accent}</span>}
            </span>
          </h1>
          <p className="sub" style={{ marginTop: 12 }}>
            {sub}
          </p>
        </div>
      </section>
      <div className="wrap">
        <div className="panel coming">
          <span className="phase">Arriving in Phase {phase}</span>
          {children || (
            <>
              <h2>This page is being built</h2>
              <p>The foundation is in place; this section comes to life in Phase {phase}.</p>
            </>
          )}
          <div style={{ marginTop: 22 }}>
            <Link className="btn btn-p" href="/">
              <Icon name="home" /> Back to Home
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
