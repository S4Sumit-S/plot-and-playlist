import Carousel from './Carousel';
import SectionHead from './SectionHead';
import TitleCard from './TitleCard';

/** A titled, scrollable row of title cards. Renders nothing when empty. */
export default function RowSection({ title, items, icon, href, linkText }) {
  if (!items?.length) return null;
  return (
    <>
      <SectionHead title={title} icon={icon} href={href} linkText={linkText} />
      <Carousel label={title}>
        {items.map((t) => (
          <TitleCard key={t.id} title={t} />
        ))}
      </Carousel>
    </>
  );
}
