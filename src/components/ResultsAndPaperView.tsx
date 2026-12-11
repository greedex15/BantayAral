import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, Trash2, XCircle } from 'lucide-react';
import { ClassGroup, Exam, ScannedPaper } from '../types';
import { getChoicesForMode } from '../lib/deped';

interface ResultsAndPaperViewProps {
  exam: Exam;
  cls?: ClassGroup;
  papers: ScannedPaper[];
  onOverrideItem: (
    paperId: string,
    itemNo: number,
    selected: string[],
    studentNo?: string,
    setVal?: 'A' | 'B' | 'C' | 'D'
  ) => void;
  onDeletePaper: (paperId: string) => void;
}

export const ResultsAndPaperView: React.FC<ResultsAndPaperViewProps> = ({
  exam,
  cls,
  papers,
  onOverrideItem,
  onDeletePaper,
}) => {
  const [selectedPaperId, setSelectedPaperId] = useState<string | null>(
    papers[0]?.id ?? null
  );

  const selectedPaper = papers.find((p) => p.id === selectedPaperId) || null;
  const choices = getChoicesForMode(exam.sheet.choices);

  const missingStudents = (cls?.students || []).filter(
    (s) => !papers.some((p) => p.studentNo === s.studentNo)
  );

  const unmatchedPapers = papers.filter(
    (p) => !p.studentNo || !(cls?.students || []).some((s) => s.studentNo === p.studentNo)
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Scores List */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">
              Scanned Papers ({papers.length})
            </h3>
            <span className="text-xs text-slate-600">Click to inspect &amp; edit</span>
          </div>

          {papers.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-600">
              No papers scanned for this exam yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {papers.map((p) => {
                const student = cls?.students.find((s) => s.studentNo === p.studentNo);
                const active = p.id === selectedPaper?.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPaperId(p.id)}
                    className={`px-4 py-3 flex items-center justify-between gap-2 cursor-pointer transition ${
                      active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">
                        #{p.studentNo || '??'} · {student?.name || 'Unmatched Student'}
                      </div>
                      <div className="text-xs text-slate-600 flex items-center gap-2 mt-0.5">
                        <span>Set {p.set}</span>
                        {p.needsReviewCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                            <AlertTriangle className="w-3 h-3" />
                            {p.needsReviewCount} Titingnan
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className="font-bold text-sm text-slate-900">
                          {p.score}/{p.maxScore}
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            p.passed ? 'text-[#0E7C4A]' : 'text-rose-700'
                          }`}
                        >
                          {p.percentage.toFixed(1)}% · {p.passed ? 'Pasado' : 'Remediation'}
                        </div>
                      </div>
                      <Eye className="w-4 h-4 text-slate-600" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {missingStudents.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wide mb-2">
              Not Yet Scanned ({missingStudents.length})
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {missingStudents.map((s) => (
                <span
                  key={s.id}
                  className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700"
                >
                  #{s.studentNo} {s.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {unmatchedPapers.length > 0 && (
          <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4 text-xs text-amber-900">
            {unmatchedPapers.length} paper(s) have a Student No. not found in {cls?.name}. Select
            the paper on the right to fix its Student No.
          </div>
        )}
      </div>

      {/* Right: Paper Inspector */}
      <div className="lg:col-span-7">
        {selectedPaper ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900">
                    {cls?.students.find((s) => s.studentNo === selectedPaper.studentNo)?.name ||
                      'Unmatched Paper'}
                  </h3>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                      selectedPaper.passed
                        ? 'bg-emerald-100 text-[#0E7C4A]'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {selectedPaper.score}/{selectedPaper.maxScore} (
                    {selectedPaper.percentage.toFixed(1)}%)
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Tap any item choice below to override the scanned answer.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={selectedPaper.studentNo}
                  onChange={(e) => {
                    const firstItem = selectedPaper.items[0];
                    if (firstItem) {
                      onOverrideItem(
                        selectedPaper.id,
                        firstItem.item,
                        firstItem.manualOverride ?? firstItem.selected,
                        e.target.value,
                        selectedPaper.set
                      );
                    }
                  }}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="">-- Assign Student --</option>
                  {(cls?.students || []).map((s) => (
                    <option key={s.id} value={s.studentNo}>
                      #{s.studentNo} · {s.name}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => {
                    onDeletePaper(selectedPaper.id);
                    setSelectedPaperId(null);
                  }}
                  className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-50"
                  title="Delete paper"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {selectedPaper.imageDataUrl && (
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-2 flex justify-center">
                <img
                  src={selectedPaper.imageDataUrl}
                  alt="Scanned paper"
                  loading="lazy"
                  decoding="async"
                  className="max-h-72 object-contain"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[420px] overflow-y-auto pr-1">
              {selectedPaper.items.map((it) => {
                const keyEntry = (
                  exam.keysBySet[selectedPaper.set] || exam.keysBySet.A
                ).find((k) => k.item === it.item);
                const chosen = it.manualOverride ?? it.selected;
                const isReview = it.status === 'review' && !it.manualOverride;
                const isCorrect =
                  keyEntry?.bonus ||
                  (chosen.length === 1 && keyEntry?.answers.includes(chosen[0]));

                return (
                  <div
                    key={it.item}
                    className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                      isReview
                        ? 'bg-amber-50 border-amber-300'
                        : isCorrect
                          ? 'bg-emerald-50/40 border-slate-200'
                          : 'bg-rose-50/40 border-rose-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {isReview ? (
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      ) : isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-[#0E7C4A] shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
                      )}
                      <span className="text-xs font-bold text-slate-900 w-6">
                        {it.item}.
                      </span>
                      {isReview && (
                        <span className="text-[10px] font-bold text-amber-800 uppercase">
                          Titingnan
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {choices.map((ch) => {
                        const active = chosen.includes(ch);
                        const isKey = keyEntry?.answers.includes(ch);
                        return (
                          <button
                            key={ch}
                            onClick={() => onOverrideItem(selectedPaper.id, it.item, [ch])}
                            className={`w-6 h-6 rounded-full text-[11px] font-bold border transition ${
                              active
                                ? isCorrect
                                  ? 'bg-[#0E7C4A] border-[#0E7C4A] text-white'
                                  : 'bg-rose-600 border-rose-600 text-white'
                                : isKey
                                  ? 'border-[#0E7C4A] border-dashed text-[#0E7C4A] bg-white'
                                  : 'border-slate-300 text-slate-600 bg-white hover:border-slate-400'
                            }`}
                          >
                            {ch}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-600 text-sm">
            Select a scanned paper from the list to inspect or correct answers.
          </div>
        )}
      </div>
    </div>
  );
};
