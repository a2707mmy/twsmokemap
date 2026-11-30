import { useLang, useT } from '../../i18n/context';
import { FAQ, RULES } from './rulesData';

export default function RulesView() {
  const lang = useLang();
  const t = useT();
  return (
    <div className="mx-auto h-full max-w-2xl overflow-y-auto px-4 py-6">
      <header className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">{t.rules.heading}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {t.rules.intro}
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        {RULES[lang].map((r) => (
          <section
            key={r.title}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <h3 className="mb-2 flex items-center gap-2 font-bold text-slate-800">
              <span className="text-xl" aria-hidden>{r.icon}</span>
              {r.title}
            </h3>
            <ul className="space-y-1.5 text-sm text-slate-600">
              {r.points.map((p, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <h3 className="mb-2 mt-6 font-bold text-slate-800">{t.rules.faq}</h3>
      <div className="space-y-2">
        {FAQ[lang].map((f) => (
          <details
            key={f.q}
            className="group rounded-xl border border-slate-200 bg-white p-3 [&_summary]:cursor-pointer"
          >
            <summary className="flex items-center justify-between text-sm font-medium text-slate-700">
              {f.q}
              <span className="text-slate-400 transition group-open:rotate-180" aria-hidden>⌄</span>
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
          </details>
        ))}
      </div>

      <footer className="mt-6 rounded-xl bg-slate-100 p-3 text-xs leading-relaxed text-slate-500">
        {t.rules.sourceLead}
        <a
          href="https://www.hpa.gov.tw/Pages/List.aspx?nodeid=41"
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-600 underline"
        >
          {t.rules.hpaLink}
        </a>
        、
        <a
          href="https://health99.hpa.gov.tw/theme/content/362"
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-600 underline"
        >
          {t.rules.h99Link}
        </a>
        {t.rules.disclaimer}
      </footer>
    </div>
  );
}
