import React, { useState } from 'react';
import { ClipboardPaste, Download, FileSpreadsheet, Info, Upload } from 'lucide-react';
import { AnswerKeyEntry, Exam } from '../types';
import { getChoicesForMode } from '../lib/deped';
import {
  downloadAnswerKeyTemplateExcel,
  parseAnswerKeyFromSpreadsheet,
  parsePastedAnswerKey,
} from '../lib/keyParser';

interface AnswerKeyEditorProps {
  exam: Exam;
  onUpdateExam: (exam: Exam) => void;
}

export const AnswerKeyEditor: React.FC<AnswerKeyEditorProps> = ({ exam, onUpdateExam }) => {
  const [activeSet, setActiveSet] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteMessage, setPasteMessage] = useState<string>('');
  const [multiCorrectMode, setMultiCorrectMode] = useState(false);

  const choices = getChoicesForMode(exam.sheet.choices);
  const entries = exam.keysBySet[activeSet] || exam.keysBySet.A;

  const totalPoints = entries.reduce((sum, e) => sum + e.points, 0);
  const answeredCount = entries.filter((e) => e.answers.length > 0 || e.bonus).length;

  const updateSetEntries = (nextEntries: AnswerKeyEntry[]) => {
    onUpdateExam({
      ...exam,
      keysBySet: {
        ...exam.keysBySet,
        [activeSet]: nextEntries,
      },
    });
  };

  const toggleAnswer = (itemNo: number, choice: string) => {
    const next = entries.map((e) => {
      if (e.item !== itemNo) return e;
      if (multiCorrectMode) {
        const exists = e.answers.includes(choice);
        const updated = exists ? e.answers.filter((a) => a !== choice) : [...e.answers, choice];
        return { ...e, answers: updated, bonus: false };
      }
      return { ...e, answers: [choice], bonus: false };
    });
    updateSetEntries(next);
  };

  const toggleBonus = (itemNo: number) => {
    const next = entries.map((e) =>
      e.item === itemNo ? { ...e, bonus: !e.bonus } : e
    );
    updateSetEntries(next);
  };

  const cyclePoints = (itemNo: number) => {
    const next = entries.map((e) =>
      e.item === itemNo ? { ...e, points: e.points >= 3 ? 1 : e.points + 1 } : e
    );
    updateSetEntries(next);
  };

  const handlePasteApply = () => {
    const res = parsePastedAnswerKey(pasteText, exam.itemCount, exam.sheet.choices, entries);
    updateSetEntries(res.entries);
    setPasteMessage(
      `Parsed ${res.parsedCount} items.${res.warnings.length ? ' Warnings: ' + res.warnings.slice(0, 3).join('; ') : ''}`
    );
    if (res.parsedCount > 0 && res.warnings.length === 0) {
      setShowPaste(false);
      setPasteText('');
    }
  };

  const handleExcelUpload = async (file: File | undefined) => {
    if (!file) return;
    const parsed = await parseAnswerKeyFromSpreadsheet(
      file,
      exam.itemCount,
      exam.sheet.choices,
      entries
    );
    updateSetEntries(parsed);
    setPasteMessage(`Imported answer key from ${file.name}.`);
  };

  const getItemSectionBadge = (itemNo: number) => {
    if (!exam.testType.enabled) return null;
    if (itemNo <= exam.testType.mc) return 'MC';
    if (itemNo <= exam.testType.mc + exam.testType.tf) return 'T/F';
    return 'Match';
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900">
            Answer key ({answeredCount}/{exam.itemCount} items · {totalPoints} points)
          </h3>
          <p className="text-xs text-slate-600">
            Any edit automatically regrades all scanned papers for this exam.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sets A-D */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {(['A', 'B', 'C', 'D'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setActiveSet(s)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  activeSet === s
                    ? 'bg-[#0E7C4A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Set {s}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={multiCorrectMode}
              onChange={(e) => setMultiCorrectMode(e.target.checked)}
              className="accent-[#0E7C4A]"
            />
            Multi-correct
          </label>

          <button
            onClick={() => setShowPaste(!showPaste)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-[#0E7C4A] border border-emerald-200 text-xs font-semibold hover:bg-emerald-100"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            Paste Key
          </button>

          <button
            onClick={() => downloadAnswerKeyTemplateExcel(exam)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Excel Template
          </button>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Import Excel/CSV
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => handleExcelUpload(e.target.files?.[0])}
            />
          </label>
        </div>
      </div>

      {pasteMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-2.5 rounded-xl flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          <span>{pasteMessage}</span>
        </div>
      )}

      {showPaste && (
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3">
          <div className="text-xs text-slate-600">
            Paste from Word, Excel, or Messenger (e.g., <code>ABCDA...</code>, <code>1. A</code>,{' '}
            <code>2. B/C</code>, <code>3. BONUS</code>, or <code>T/F / Tama / Mali</code>). Section
            headers like <em>&ldquo;Test II. True or False&rdquo;</em> are skipped automatically.
          </div>
          <textarea
            rows={5}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'1. A\n2. C\nTest II. True or False\n3. T\n4. F\n5. BONUS'}
            className="w-full rounded-xl border border-slate-300 p-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowPaste(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              onClick={handlePasteApply}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#0E7C4A] text-white hover:bg-emerald-700"
            >
              Apply to Set {activeSet}
            </button>
          </div>
        </div>
      )}

      {/* Items List */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {entries.map((entry) => {
          const sec = getItemSectionBadge(entry.item);
          const itemChoices =
            sec === 'T/F' && choices.includes('A') && choices.includes('B')
              ? ['T', 'F']
              : choices;

          return (
            <div
              key={entry.item}
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
            >
              <div className="flex items-center gap-3 min-w-[110px]">
                <span className="font-bold text-slate-900 w-8 text-right">{entry.item}.</span>
                <button
                  onClick={() => cyclePoints(entry.item)}
                  title="Click to cycle points (1, 2, 3)"
                  className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                    entry.points > 1
                      ? 'bg-emerald-50 border-emerald-200 text-[#0E7C4A]'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {entry.points} {entry.points === 1 ? 'pt' : 'pts'}
                </button>
                {sec && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    {sec}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {itemChoices.map((ch) => {
                  const mapped =
                    sec === 'T/F' && !choices.includes('T')
                      ? ch === 'T'
                        ? 'A'
                        : 'B'
                      : ch;
                  const active = !entry.bonus && entry.answers.includes(mapped);
                  return (
                    <button
                      key={ch}
                      onClick={() => toggleAnswer(entry.item, mapped)}
                      className={`w-9 h-9 rounded-full font-bold text-sm border transition ${
                        active
                          ? 'bg-[#0E7C4A] border-[#0E7C4A] text-white shadow-xs'
                          : 'bg-white border-slate-300 text-slate-700 hover:border-emerald-500'
                      }`}
                      title={sec === 'T/F' && mapped !== ch ? `${ch} (Bubble ${mapped})` : ch}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => toggleBonus(entry.item)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  entry.bonus
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Bonus
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
