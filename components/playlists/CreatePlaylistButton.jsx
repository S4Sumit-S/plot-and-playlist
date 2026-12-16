'use client';
import { useRef } from 'react';
import Icon from '@/components/Icon';
import { createPlaylistAction } from '@/app/playlists/actions';
import PlaylistForm from './PlaylistForm';
import { track } from '@/lib/analytics';

/** "Create New Playlist" button that opens a dialog. Signed-out visitors are sent to sign up. */
export default function CreatePlaylistButton({
  signedIn,
  canPublish = true,
  className = 'btn btn-p',
  label = 'Create New Playlist',
}) {
  const ref = useRef(null);
  if (!signedIn)
    return (
      <a className={className} href="/signup?callbackUrl=%2Fplaylists">
        <Icon name="plus" /> {label}
      </a>
    );
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          track('playlist_create_click', { source: 'playlists_page' });
          ref.current?.showModal();
        }}
      >
        <Icon name="plus" /> {label}
      </button>
      <dialog
        ref={ref}
        className="pldialog"
        aria-labelledby="newpl-h"
        onClick={(e) => e.target === ref.current && ref.current.close()}
      >
        <div className="pldialog-in">
          <button
            type="button"
            className="pldialog-x"
            onClick={() => ref.current?.close()}
            aria-label="Close"
          >
            <Icon name="x" />
          </button>
          <h2 id="newpl-h" className="h2">
            Create a New Playlist
          </h2>
          <PlaylistForm
            action={createPlaylistAction}
            initial={{ isPublic: canPublish }}
            canPublish={canPublish}
          >
            <button type="button" className="linkbtn" onClick={() => ref.current?.close()}>
              Cancel
            </button>
          </PlaylistForm>
        </div>
      </dialog>
    </>
  );
}
