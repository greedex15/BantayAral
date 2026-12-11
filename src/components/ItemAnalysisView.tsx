import React, { useState } from 'react';
import { Plus, Trash2, Users } from 'lucide-react';
import { ClassGroup, Competency, Exam, ScannedPaper } from '../types';
import { computeItemAnalysis, getChoicesForMode, getDepEdMasteryLevel } from '../lib/deped';
import { createRecordId } from '../lib/ids';

interface ItemAnalysisViewProps {
  exam: Exam;
  cls?: ClassGroup;
  papers: ScannedPaper[];
  onUpdateExam: (exam: Exam) => void;
}

export const ItemAnalysisView: React.FC<ItemAnalysisViewProps> = ({
  exam,
  cls,
  papers,
  onUpdateExam,
}) => {
  const [sortMode, setSortMode] = useState<'item' | 'hardest'>('item');
  const [editingComps, setEditingComps] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newItemsStr, setNewItemsStr] = useState('');

  const analysis = computeItemAnalysis(exam, papers);
  const choices = getChoicesForMode(exam.sheet.choices);
  const sortedStats =
    sortMode === 'hardest'
      ? [...analysis.stats].sort((a, b) => a.pctCorrect - b.pctCorrect)
      : analysis.stats;

  const parseItemRange = (str: string): number[] => {
    const out = new Set<number>();
    for (const part of str.split(',')) {
      const p = part.trim();
      if (!p) continue;
      const range = p.match(/^(\d+)\s*-\s*(\d+)$/);
      if (range) {
        const a = Math.max(1, Number(range[1]));
        const b = Math.min(exam.itemCount, Number(range[2]));
        for (let i = a; i <= b; i++) out.add(i);
      } else if (/^\d+$/.test(p)) {
        const n = Number(p);
        if (n >= 1 && n <= exam.itemCount) out.add(n);
      }
    }
    return Array.from(out).sort((a, b) => a - b);
  };

  const handleAddCompetency = () => {
    if (!newDesc.trim()) return;
    const items = parseItemRange(newItemsStr);
    if (items.length === 0) return;
    const comp: Competency = {
      id: createRecordId(),
      code: newCode.trim() || 'MELC',
      description: newDesc.trim(),
      items,
    };
    onUpdateExam({ ...exam, competencies: [...exam.competencies, comp] });
    setNewCode('');
    setNewDesc('');
    setNewItemsStr('');
  };

  const removeCompetency = (id: string) => {
    onUpdateExam({
      ...exam,
      competencies: exam.competencies.filter((c) => c.id !== id),
    });
  };

  // Compute competency mastery + remediation list
  const compSummaries = exam.competencies
    .map((c) => {
      const compStats = analysis.stats.filter((s) => c.items.includes(s.item));
      const meanPct =
        compStats.length > 0
          ? compStats.reduce((sum, s) => sum + s.pctCorrect, 0) / compStats.length
          : 0;
      const mastery = getDepEdMasteryLevel(meanPct);

      const remediation = papers
        .filter((p) => {
          const correct = c.items.filter((itemNo) => {
            const k = (exam.keysBySet[p.set] || exam.keysBySet.A).find(
              (entry) => entry.item === itemNo
            );
            if (k?.bonus) return true;
            const res = p.items.find((it) => it.item === itemNo);
            const chosen = res ? res.manualOverride ?? res.selected : [];
            return chosen.length === 1 && k?.answers.includes(chosen[0]);
          }).length;
          return c.items.length > 0 && (correct / c.items.length) * 100 < exam.passingRate;
        })
        .map(
          (p) =>
            cls?.students.find((s) => s.studentNo === p.studentNo)?.name ||
            `Student #${p.studentNo || '?'}`
        );

      return { comp: c, meanPct, mastery, remediation };
    })
    .sort((a, b) => a.meanPct - b.meanPct);

  return (
    <div className="space-y-5">
      {/* Competencies Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-bold text-slate-900">Competencies (least mastered first)</h3>
            <p className="text-xs text-slate-600">
              MELC mastery &amp; students needing remediation (&lt; {exam.passingRate}%)
            </p>
          </div>
          <button
            onClick={() => setEditingComps(!editingComps)}
            className="text-xs font-semibold text-[#0E7C4A] hover:underline"
          >
            {editingComps ? 'Done' : 'Edit competencies'}
          </button>
        </div>

        {compSummaries.length === 0 ? (
          <p className="text-sm text-slate-600">
            No competencies mapped yet. Click &ldquo;Edit competencies&rdquo; to assign MELC item
            ranges.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {compSummaries.map(({ comp, meanPct, mastery, remediation }) => (
              <div key={comp.id} className="py-3 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 text-sm">
                    {comp.code ? `${comp.code} · ` : ''}
                    {comp.description}
                  </div>
                  <div className="text-xs text-slate-600">
                    {mastery.label} · {comp.items.length} items ({comp.items[0]}–
                    {comp.items[comp.items.length - 1]})
                  </div>
                  {remediation.length > 0 && (
                    <div className="text-xs text-rose-700 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Remediation ({remediation.length}): {remediation.join(' · ')}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-[#0E7C4A] text-base">
                    {meanPct.toFixed(1)}%
                  </span>
                  {editingComps && (
                    <button
                      onClick={() => removeCompetency(comp.id)}
                      className="p-1 text-rose-700 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {editingComps && (
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-4 gap-2">
            <input
              type="text"
              placeholder="Code (e.g. S6LT-IIa-1)"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Competency description"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm md:col-span-2"
            />
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Items (e.g. 1-10)"
                value={newItemsStr}
                onChange={(e) => setNewItemsStr(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                onClick={handleAddCompetency}
                className="px-3 py-2 rounded-xl bg-[#0E7C4A] text-white font-semibold text-sm hover:bg-emerald-700 shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Type of Test Breakdown */}
      {analysis.testTypeBreakdown.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="font-bold text-slate-900 mb-3">Score &amp; MPS by Type of Test</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {analysis.testTypeBreakdown.map((t) => (
              <div key={t.label} className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-xs font-medium text-slate-600">
                  {t.label} ({t.count} items)
                </div>
                <div className="text-xl font-bold text-[#0E7C4A] mt-1">
                  {t.meanPct.toFixed(1)}%
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Least Mastered Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h3 className="font-bold text-slate-900 mb-2">
          Least mastered (lowest % correct)
        </h3>
        {papers.length === 0 ? (
          <p className="text-sm text-slate-600">Scan papers to compute least mastered items.</p>
        ) : (
          <>
            <p className="text-sm text-slate-700 leading-relaxed">
              {analysis.leastMastered
                .map((it) => `#${it.item} (${it.pctCorrect.toFixed(0)}%)`)
                .join(' · ')}
            </p>
            <p className="text-xs text-slate-600 mt-2">
              Upper/lower group: {analysis.upperLowerCount} paper(s) each (27% of {papers.length}).
            </p>
          </>
        )}
      </div>

      {/* Sort Toggle */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSortMode('item')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition ${
            sortMode === 'item'
              ? 'bg-emerald-100 border-emerald-300 text-[#0E7C4A]'
              : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          Ayon sa item
        </button>
        <button
          onClick={() => setSortMode('hardest')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition ${
            sortMode === 'hardest'
              ? 'bg-emerald-100 border-emerald-300 text-[#0E7C4A]'
              : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          Pinakamahirap muna
        </button>
      </div>

      {/* Item Cards with Distractor Bars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sortedStats.map((st) => {
          const maxBar = Math.max(
            1,
            ...Object.values(st.choiceCounts),
            st.blankCount,
            st.multiCount
          );
          const keyEntry = exam.keysBySet.A.find((k) => k.item === st.item);

          return (
            <div key={st.item} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-900">
                  Item {st.item}{' '}
                  <span className="text-xs font-medium text-slate-600">
                    (Key: {st.isBonus ? 'BONUS' : keyEntry?.answers.join('/') || '—'})
                  </span>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${st.verdict.badgeClass}`}
                >
                  {st.verdict.action}
                </span>
              </div>

              <div className="text-xs text-slate-600 space-y-0.5">
                <div>
                  {st.correctCount}/{st.totalPapers} tama ({st.pctCorrect.toFixed(0)}%) ·{' '}
                  <strong>p = {st.difficultyP.toFixed(2)}</strong> {st.difficultyLabel}
                </div>
                <div>
                  <strong>D = {st.discriminationD.toFixed(2)}</strong> {st.verdict.quality}
                </div>
              </div>

              {/* Distractor Analysis Bar Chart */}
              <div className="grid grid-cols-6 gap-2 pt-2 items-end text-center">
                {choices.map((ch) => {
                  const cnt = st.choiceCounts[ch] || 0;
                  const isKey = keyEntry?.answers.includes(ch);
                  const hPct = Math.round((cnt / maxBar) * 100);
                  return (
                    <div key={ch} className="flex flex-col items-center">
                      <span className="text-[11px] font-semibold text-slate-700 mb-1">{cnt}</span>
                      <div className="w-full h-8 flex items-end">
                        <div
                          style={{ height: `${Math.max(8, hPct)}%` }}
                          className={`w-full rounded-sm ${
                            isKey ? 'bg-[#0E7C4A]' : 'bg-slate-400'
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[11px] mt-1 font-semibold ${
                          isKey ? 'text-[#0E7C4A]' : 'text-slate-600'
                        }`}
                      >
                        {ch}
                      </span>
                    </div>
                  );
                })}
                <div className="flex flex-col items-center">
                  <span className="text-[11px] font-semibold text-slate-700 mb-1">
                    {st.blankCount}
                  </span>
                  <div className="w-full h-8 flex items-end">
                    <div
                      style={{
                        height: `${Math.max(8, Math.round((st.blankCount / maxBar) * 100))}%`,
                      }}
                      className="w-full rounded-sm bg-slate-300"
                    />
                  </div>
                  <span className="text-[11px] mt-1 text-slate-600">—</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-[11px] font-semibold text-slate-700 mb-1">
                    {st.multiCount}
                  </span>
                  <div className="w-full h-8 flex items-end">
                    <div
                      style={{
                        height: `${Math.max(8, Math.round((st.multiCount / maxBar) * 100))}%`,
                      }}
                      className="w-full rounded-sm bg-amber-400"
                    />
                  </div>
                  <span className="text-[11px] mt-1 text-slate-600">2+</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
