import Link from 'next/link';
import Icon from './Icon';

/** The rounded strip of icon + label features used under heroes. */
export default function FeatureStrip({ items, className = 'strip', style }) {
  return (
    <div className={className} style={style}>
      {items.map((f) => {
        const Tag = f.href ? Link : 'div';
        return (
          <Tag key={f.label} {...(f.href ? { href: f.href, className: 'fslink' } : {})}>
            <Icon name={f.icon} />
            <span>
              {f.sub ? (
                <>
                  <b>{f.label}</b>
                  <small>{f.sub}</small>
                </>
              ) : (
                f.label.split('\n').map((l, i) => (
                  <span key={i}>
                    {i > 0 && <br />}
                    {l}
                  </span>
                ))
              )}
            </span>
          </Tag>
        );
      })}
    </div>
  );
}
