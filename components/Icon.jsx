import { ICON_PATHS } from './icon-paths';

/** Line icon from the site's icon set, e.g. <Icon name="book" />. */
export default function Icon({ name, className = '', style, title }) {
  return (
    <svg
      className={`i ${className}`.trim()}
      viewBox="0 0 24 24"
      style={style}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      // Paths come from our own static icon file, never from user input.
      dangerouslySetInnerHTML={{
        __html:
          (title ? `<title>${String(title).replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</title>` : '') +
          (Object.hasOwn(ICON_PATHS, name) ? ICON_PATHS[name] : ''),
      }}
    />
  );
}
