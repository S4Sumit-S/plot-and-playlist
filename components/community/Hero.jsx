import Icon from '@/components/Icon';

/** The Community banner used across community pages. */
export default function CommunityHero({ title = 'Community', sub, children, compact = false }) {
  return (
    <section className="hero phero" style={{ minHeight: compact ? 240 : 300 }}>
      <div className="bg" style={{ backgroundImage: 'url(/img/community.jpg)' }} />
      <div className="in" style={{ padding: compact ? '34px 40px 70px 120px' : '40px 40px 90px 120px' }}>
        <h1 style={{ fontSize: compact ? 52 : 62 }}>
          <Icon name="users" />
          <span>
            <span className="uline accent">{title}</span>
          </span>
        </h1>
        {sub && (
          <p className="sub" style={{ marginTop: 12 }}>
            {sub}
          </p>
        )}
        {children}
      </div>
    </section>
  );
}
