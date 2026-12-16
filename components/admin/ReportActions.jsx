'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import { hideAction, resolveReportAction } from '@/app/community/actions';

/** Buttons on one report: hide (or unhide) what was reported, or dismiss the report. */
export default function ReportActions({ report }) {
  const router = useRouter();
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  const t = report.target;
  const go = (fn) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r?.error) setError(r.error);
      else router.refresh();
    });
  const canHide = t && (report.targetType === 'post' || report.targetType === 'comment');
  return (
    <div className="row-start">
      {canHide &&
        (t.isHidden ? (
          <button
            type="button"
            className="btn btn-l btn-sm"
            disabled={pending}
            onClick={() => go(() => hideAction(report.targetType, t.id, false))}
          >
            <Icon name="eye" /> Unhide
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-p btn-sm"
            disabled={pending}
            onClick={() => go(() => hideAction(report.targetType, t.id, true))}
          >
            <Icon name="eyeoff" /> Hide {report.targetType}
          </button>
        ))}
      {report.status === 'OPEN' && (
        <>
          {report.targetType === 'user' && (
            <button
              type="button"
              className="btn btn-p btn-sm"
              disabled={pending}
              onClick={() => go(() => resolveReportAction(report.id, 'ACTIONED'))}
              title="Mark as dealt with (suspend the account from Admin → Users)"
            >
              <Icon name="check" /> Dealt with
            </button>
          )}
          <button
            type="button"
            className="btn btn-ol btn-sm"
            disabled={pending}
            onClick={() => go(() => resolveReportAction(report.id, 'DISMISSED'))}
          >
            <Icon name="x" /> Dismiss
          </button>
        </>
      )}
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
