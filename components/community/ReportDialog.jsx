'use client';
import { useRef, useState, useTransition } from 'react';
import Icon from '@/components/Icon';
import Toast from '@/components/Toast';
import { reportAction } from '@/app/community/actions';

const REASONS = [
  'Spam or advertising',
  'Spoilers without a warning',
  'Harassment, bullying or hate',
  'Inappropriate or explicit content',
];

/** "Report" link that opens a short form. Reports go to the moderators, never to the person reported. */
export default function ReportDialog({ type, id, label = 'Report', className = 'menuitem' }) {
  const ref = useRef(null);
  const [reason, setReason] = useState(REASONS[0]);
  const [other, setOther] = useState('');
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  const what = { post: 'post', comment: 'comment', user: 'member' }[type];

  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()}>
        <Icon name="eyeoff" /> {label}
      </button>
      <dialog
        ref={ref}
        className="pldialog"
        aria-labelledby={`rep-${id}`}
        onClick={(e) => e.target === ref.current && ref.current.close()}
      >
        <form
          className="pldialog-in plform"
          onSubmit={(e) => {
            e.preventDefault();
            const full = reason === 'other' ? other : other ? `${reason}: ${other}` : reason;
            start(async () => {
              const r = await reportAction({ type, id, reason: full });
              if (r?.error) setMsg({ kind: 'err', text: r.error });
              else {
                ref.current?.close();
                setMsg({ kind: 'ok', text: 'Thanks. The moderators will take a look.' });
                setTimeout(() => setMsg(null), 3000);
              }
            });
          }}
        >
          <button
            type="button"
            className="pldialog-x"
            onClick={() => ref.current?.close()}
            aria-label="Close"
          >
            <Icon name="x" />
          </button>
          <h2 id={`rep-${id}`} className="h2">
            Report this {what}
          </h2>
          <p className="muted">Only the moderators see reports. The person won’t know who reported them.</p>
          <fieldset className="reasons">
            <legend className="vh">Reason</legend>
            {[...REASONS, 'other'].map((r) => (
              <label key={r} className="check">
                <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />
                <span>{r === 'other' ? 'Something else' : r}</span>
              </label>
            ))}
          </fieldset>
          <label>
            {reason === 'other' ? 'What’s wrong?' : 'Anything to add?'} <small>(optional)</small>
            <textarea
              className="field"
              rows={3}
              maxLength={400}
              value={other}
              required={reason === 'other'}
              onChange={(e) => setOther(e.target.value)}
            />
          </label>
          <div className="row-end">
            <button type="button" className="linkbtn" onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button className="btn btn-p" disabled={pending}>
              {pending ? 'Sending…' : 'Send report'}
            </button>
          </div>
        </form>
      </dialog>
      {msg && <Toast kind={msg.kind}>{msg.text}</Toast>}
    </>
  );
}
