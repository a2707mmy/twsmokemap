import { FAQ, RULES } from './rulesData';

export default function RulesView() {
  return (
    <div className="mx-auto h-full max-w-2xl overflow-y-auto px-4 py-6">
      <header className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">吸菸規則小百科</h2>
        <p className="mt-1 text-sm text-slate-500">
          依《菸害防制法》（2023/3/22 修正施行）整理重點，共建無菸友善環境。
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        {RULES.map((r) => (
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

      <h3 className="mb-2 mt-6 font-bold text-slate-800">常見問答</h3>
      <div className="space-y-2">
        {FAQ.map((f) => (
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
        資料整理自衛生福利部國民健康署。詳情與最新公告請參考官方網站：
        <a
          href="https://www.hpa.gov.tw/Pages/List.aspx?nodeid=41"
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-600 underline"
        >
          國民健康署 · 菸害防制
        </a>
        、
        <a
          href="https://health99.hpa.gov.tw/theme/content/362"
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-600 underline"
        >
          健康九九 · 禁菸區說明
        </a>
        。本頁僅供參考，實際規定以法令及現場公告為準。
      </footer>
    </div>
  );
}
