import { useState } from 'react';
import { useT } from '../../i18n/context';
import { addFeedback } from '../../lib/data';

// 簡易防灌水：每小時最多 3 則
const KEY = 'twsmokemap_feedback_times';
const WINDOW_MS = 60 * 60 * 1000;
const MAX = 3;
function canSend(): boolean {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? '[]') as number[];
    return t.filter((x) => Date.now() - x < WINDOW_MS).length < MAX;
  } catch {
    return true;
  }
}
function recordSend() {
  try {
    const t = (JSON.parse(localStorage.getItem(KEY) ?? '[]') as number[]).filter(
      (x) => Date.now() - x < WINDOW_MS,
    );
    t.push(Date.now());
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    /* ignore */
  }
}

export default function ContactView() {
  const t = useT();
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!message.trim()) {
      setError(t.contact.needMessage);
      return;
    }
    if (!canSend()) {
      setError(t.contact.tooMany);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await addFeedback({ message: message.trim(), contact: contact.trim() || undefined });
      recordSend();
      setDone(true);
    } catch {
      setError(t.contact.failed);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <span className="text-4xl" aria-hidden>💌</span>
        <h2 className="text-lg font-bold text-slate-800">{t.contact.thanksTitle}</h2>
        <p className="max-w-xs text-sm text-slate-500">
          {t.contact.thanksBody}
        </p>
        <button
          onClick={() => {
            setDone(false);
            setMessage('');
            setContact('');
          }}
          className="mt-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          {t.contact.again}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto h-full max-w-xl overflow-y-auto px-4 py-6">
      <header className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">{t.contact.title}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {t.contact.intro}
        </p>
      </header>

      <div className="space-y-4">
        <div>
          <label htmlFor="msg" className="mb-1.5 block text-sm font-medium text-slate-700">
            {t.contact.message} <span className="text-red-500">*</span>
          </label>
          <textarea
            id="msg"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={6}
            maxLength={1000}
            placeholder={t.contact.messagePlaceholder}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          <p className="mt-1 text-right text-xs text-slate-400">{message.length}/1000</p>
        </div>

        <div>
          <label htmlFor="contact" className="mb-1.5 block text-sm font-medium text-slate-700">
            {t.contact.contact}
          </label>
          <input
            id="contact"
            type="text"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            maxLength={120}
            placeholder={t.contact.contactPlaceholder}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          onClick={submit}
          disabled={submitting}
          className="w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
        >
          {submitting ? t.contact.submitting : t.contact.submit}
        </button>

        <p className="text-[11px] leading-relaxed text-slate-400">
          {t.contact.privacy}
        </p>

        <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
          {t.contact.author}
        </p>
      </div>
    </div>
  );
}
