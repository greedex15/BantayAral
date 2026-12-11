import React, { useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { ClassGroup, Exam, ScannedPaper } from '../types';
import { computeItemAnalysis, getDepEdMasteryLevel } from '../lib/deped';
import { exportExamToExcel } from '../lib/keyParser';

interface ReportsViewProps {
  exam: Exam;
  cls?: ClassGroup;
  papers: ScannedPaper[];
  schoolName: string;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  exam,
  cls,
  papers,
  schoolName,
}) => {
  const [mode, setMode] = useState<'test-report' | 'report-cards'>('test-report');
  const analysis = computeItemAnalysis(exam, papers);
  const mastery = getDepEdMasteryLevel(analysis.mps);

  const remediationList = papers.filter((p) => !p.passed);

  return (
    <div className="space-y-4">
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMode('test-report')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
              mode === 'test-report'
                ? 'bg-[#0E7C4A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            School Head Test Report (PDF)
          </button>
          <button
            onClick={() => setMode('report-cards')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
              mode === 'report-cards'
                ? 'bg-[#0E7C4A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Student Report Cards (PDF)
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => exportExamToExcel(exam, cls, papers)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-[#0E7C4A] font-semibold text-xs hover:bg-emerald-100"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel (.xlsx)
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0E7C4A] text-white font-semibold text-xs hover:bg-emerald-700"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {mode === 'test-report' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 print-sheet-container space-y-6 text-slate-900">
          <div className="border-b-2 border-slate-800 pb-4 flex justify-between items-end">
            <div>
              <div className="text-xs uppercase tracking-widest text-slate-600 font-semibold">
                {schoolName || cls?.schoolName || 'DepEd School Test Report'}
              </div>
              <h2 className="text-2xl font-extrabold mt-1">{exam.title}</h2>
              <div className="text-sm text-slate-600 mt-1">
                {cls?.name} · {exam.subject} · {exam.date}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-600">MPS</div>
              <div className="text-2xl font-extrabold text-[#0E7C4A]">
                {analysis.mps.toFixed(2)}%
              </div>
              <div className="text-xs font-semibold text-slate-700">{mastery.label}</div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 text-center">
            <div className="border border-slate-200 rounded-xl p-3">
              <div className="text-xs text-slate-600">Tested</div>
              <div className="text-lg font-bold">{papers.length}</div>
            </div>
            <div className="border border-slate-200 rounded-xl p-3">
              <div className="text-xs text-slate-600">Mean</div>
              <div className="text-lg font-bold">{analysis.mean.toFixed(2)}</div>
            </div>
            <div className="border border-slate-200 rounded-xl p-3">
              <div className="text-xs text-slate-600">Passed (&ge;{exam.passingRate}%)</div>
              <div className="text-lg font-bold">
                {analysis.passedCount}/{papers.length}
              </div>
            </div>
            <div className="border border-slate-200 rounded-xl p-3">
              <div className="text-xs text-slate-600">High / Low</div>
              <div className="text-lg font-bold">
                {analysis.highest} / {analysis.lowest}
              </div>
            </div>
          </div>

          {analysis.testTypeBreakdown.length > 0 && (
            <div>
              <h3 className="font-bold text-sm mb-2">MPS by Type of Test</h3>
              <table className="w-full text-xs border border-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="p-2 text-left border-b">Test Part</th>
                    <th className="p-2 text-right border-b">Items</th>
                    <th className="p-2 text-right border-b">Mean %</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.testTypeBreakdown.map((t) => (
                    <tr key={t.label} className="border-b">
                      <td className="p-2 font-medium">{t.label}</td>
                      <td className="p-2 text-right">{t.count}</td>
                      <td className="p-2 text-right font-semibold">{t.meanPct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div>
            <h3 className="font-bold text-sm mb-2">
              Least Mastered Items &amp; Remediation List ({remediationList.length} students)
            </h3>
            <p className="text-xs text-slate-700 mb-2">
              <strong>Least Mastered:</strong>{' '}
              {analysis.leastMastered
                .slice(0, 8)
                .map((i) => `#${i.item} (${i.pctCorrect.toFixed(0)}%)`)
                .join(', ')}
            </p>
            {remediationList.length > 0 && (
              <p className="text-xs text-rose-700">
                <strong>Needs Remediation:</strong>{' '}
                {remediationList
                  .map(
                    (p) =>
                      `${cls?.students.find((s) => s.studentNo === p.studentNo)?.name || '#' + p.studentNo} (${p.percentage.toFixed(0)}%)`
                  )
                  .join(' · ')}
              </p>
            )}
          </div>

          <div>
            <h3 className="font-bold text-sm mb-2">Learner Scores</h3>
            <table className="w-full text-xs border border-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="p-2 text-left border-b">No.</th>
                  <th className="p-2 text-left border-b">Student Name</th>
                  <th className="p-2 text-right border-b">Score</th>
                  <th className="p-2 text-right border-b">%</th>
                  <th className="p-2 text-left border-b">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {papers.map((p) => {
                  const st = cls?.students.find((s) => s.studentNo === p.studentNo);
                  return (
                    <tr key={p.id} className="border-b">
                      <td className="p-2">{p.studentNo}</td>
                      <td className="p-2 font-medium">{st?.name || 'Unmatched'}</td>
                      <td className="p-2 text-right">
                        {p.score}/{p.maxScore}
                      </td>
                      <td className="p-2 text-right">{p.percentage.toFixed(1)}%</td>
                      <td className="p-2">{p.passed ? 'Passed' : 'For Remediation'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-12 pt-8 text-xs">
            <div>
              <div className="text-slate-600 mb-6">Prepared by:</div>
              <div className="border-t border-slate-800 pt-1 font-bold">
                {exam.preparedBy || 'Subject Teacher'}
              </div>
            </div>
            <div>
              <div className="text-slate-600 mb-6">Noted by:</div>
              <div className="border-t border-slate-800 pt-1 font-bold">
                {exam.notedBy || 'School Head / Principal'}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {papers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
              Scan papers first to generate individual student report cards.
            </div>
          ) : (
            papers.map((p, idx) => {
              const st = cls?.students.find((s) => s.studentNo === p.studentNo);
              const keySet = exam.keysBySet[p.set] || exam.keysBySet.A;
              const masterySt = getDepEdMasteryLevel(p.percentage);

              return (
                <div
                  key={p.id}
                  className={`bg-white rounded-2xl border border-slate-200 p-6 print-sheet-container space-y-4 ${
                    idx < papers.length - 1 ? 'print-page-break' : ''
                  }`}
                >
                  <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                    <div>
                      <div className="text-xs text-slate-600">
                        {schoolName || cls?.schoolName} · {cls?.name}
                      </div>
                      <h3 className="text-lg font-extrabold text-slate-900">
                        {st?.name || `Student #${p.studentNo}`}
                      </h3>
                      <div className="text-xs text-slate-600">
                        {exam.title} ({exam.subject}) · {exam.date} · Set {p.set}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-extrabold text-[#0E7C4A]">
                        {p.score} / {p.maxScore}
                      </div>
                      <div className="text-xs font-semibold text-slate-700">
                        {p.percentage.toFixed(1)}% · {masterySt.label}
                      </div>
                    </div>
                  </div>

                  {exam.competencies.length > 0 && (
                    <div>
                      <div className="text-xs font-bold text-slate-700 mb-1.5">
                        Competency Mastery
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {exam.competencies.map((c) => {
                          const got = c.items.filter((itemNo) => {
                            const k = keySet.find((x) => x.item === itemNo);
                            if (k?.bonus) return true;
                            const r = p.items.find((x) => x.item === itemNo);
                            const ch = r ? r.manualOverride ?? r.selected : [];
                            return ch.length === 1 && k?.answers.includes(ch[0]);
                          }).length;
                          const pct = c.items.length > 0 ? (got / c.items.length) * 100 : 0;
                          return (
                            <div
                              key={c.id}
                              className="text-xs border border-slate-200 rounded-lg px-3 py-2 flex justify-between"
                            >
                              <span className="truncate pr-2">
                                {c.code}: {c.description}
                              </span>
                              <span className="font-bold shrink-0">
                                {got}/{c.items.length} ({pct.toFixed(0)}%)
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="text-xs font-bold text-slate-700 mb-1.5">Item-by-Item Answers</div>
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 text-[11px]">
                      {p.items.map((it) => {
                        const k = keySet.find((x) => x.item === it.item);
                        const ch = it.manualOverride ?? it.selected;
                        const ok =
                          k?.bonus || (ch.length === 1 && k?.answers.includes(ch[0]));
                        return (
                          <div
                            key={it.item}
                            className={`px-1.5 py-1 rounded border text-center ${
                              ok
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                            }`}
                          >
                            <div className="font-bold">{it.item}</div>
                            <div>{ch.join('/') || '—'}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
