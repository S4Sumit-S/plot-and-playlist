'use client';
import { useState } from 'react';
import Icon from '@/components/Icon';

const MAX = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/** Photo upload that checks size and type in the browser first, so big files never get sent. */
export default function PhotoForm({ action }) {
  const [problem, setProblem] = useState(null);
  const check = (file) => {
    if (!file) return null;
    if (file.type && !TYPES.includes(file.type)) return 'Please choose a JPG, PNG, WebP or GIF image.';
    if (file.size > MAX)
      return `That photo is ${(file.size / 1024 / 1024).toFixed(1)} MB. Please choose one under 5 MB.`;
    return null;
  };
  return (
    <form
      action={action}
      className="photoform"
      onSubmit={(e) => {
        const p = check(e.currentTarget.photo.files[0]);
        if (p) {
          e.preventDefault();
          setProblem(p);
        }
      }}
    >
      <input
        type="file"
        name="photo"
        accept="image/jpeg,image/png,image/webp,image/gif"
        required
        onChange={(e) => setProblem(check(e.target.files[0]))}
        aria-describedby="photo-help"
      />
      <small id="photo-help" className="muted">
        JPG, PNG, WebP or GIF, up to 5 MB. It is cropped to a square.
      </small>
      {problem && (
        <span className="ferr" role="alert">
          {problem}
        </span>
      )}
      <div className="btnrow">
        <button className="btn btn-p" type="submit" disabled={Boolean(problem)}>
          <Icon name="cam" /> Upload photo
        </button>
      </div>
    </form>
  );
}
