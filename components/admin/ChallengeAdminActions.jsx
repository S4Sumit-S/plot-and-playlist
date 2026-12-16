'use client';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { deleteChallengeAction } from '@/app/community/actions';

export default function ChallengeAdminActions({ id }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <span className="row-start">
      <a className="btn btn-ol btn-sm" href={`/admin/challenges?edit=${id}`}>
        Edit
      </a>
      <button
        type="button"
        className="btn btn-ol btn-sm btn-del"
        disabled={pending}
        onClick={() => {
          if (!window.confirm('Delete this challenge? Everyone’s progress in it is removed.')) return;
          start(async () => {
            const r = await deleteChallengeAction(id);
            if (r?.error) alert(r.error);
            router.refresh();
          });
        }}
      >
        Delete
      </button>
    </span>
  );
}
