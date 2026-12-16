'use client';
import { useState } from 'react';

/** Real cover laid over the designed one; removes itself if the image fails to load. */
export default function CoverImage({ src }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return <img className="real" src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}
