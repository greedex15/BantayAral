import React, { useState } from 'react';
import {
  ClipboardPaste,
  Cloud,
  Download,
  FileSpreadsheet,
  HardDrive,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AppSettings,
  BubbleSize,
  ChoiceMode,
  ClassGroup,
  Exam,
  FormPreset,
  GradeComponent,
  PaperSize,
  Student,
  TermKey,
} from '../types';
import {
  downloadStudentTemplateExcel,
  parsePastedStudents,
  parseStudentsFromSpreadsheet,
} from '../lib/keyParser';
import { getDefaultSheetForItemCount } from '../lib/sheetGeometry';
import { AnswerSheetSvg } from './AnswerSheetSvg';
import { createRecordId } from '../lib/ids';

/* -------------------------------- Classes Manager ------------------------------- */
export const ClassesManager: React.FC<{
  classes: ClassGroup[];
  defaultSchool: string;
  onAddClass: (cls: ClassGroup) => void;
  onUpdateClass: (cls: ClassGroup) => void;
  onDeleteClass: (id: string) => void;
}> = ({ classes, defaultSchool, onAddClass, onUpdateClass, onDeleteClass }) => {
  const [selectedId, setSelectedId] = useState(classes[0]?.id || '');
  const active = classes.find((c) => c.id === selectedId) || classes[0];

  const [newClassName, setNewClassName] = useState('');
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [singleName, setSingleName] = useState('');
  const [singleLrn, setSingleLrn] = useState('');

  const handleCreateClass = () => {
    const trimmed = newClassName.trim();
    if (!trimmed) return;
    const cls: ClassGroup = {
      id: createRecordId(),
      name: trimmed,
      schoolName: defaultSchool,
      subjects: ['Science', 'Math'],
      students: [],
    };
    onAddClass(cls);
    setSelectedId(cls.id);
    setNewClassName('');
  };

  const handleAddSingle = () => {
    if (!active || !singleName.trim()) return;
    const nextNo = String(active.students.length + 1).padStart(2, '0');
    onUpdateClass({
      ...active,
      students: [
        ...active.students,
        {
          id: createRecordId(),
          studentNo: nextNo,
          name: singleName.trim(),
          lrnOrId: singleLrn.trim() || undefined,
        },
      ],
    });
    setSingleName('');
    setSingleLrn('');
  };

  const handlePasteStudents = () => {
    if (!active || !pasteText.trim()) return;
    const parsed = parsePastedStudents(pasteText, active.students.length + 1);
    onUpdateClass({
      ...active,
      students: [...active.students, ...parsed],
    });
    setPasteText('');
    setPasteMode(false);
  };

  const handleSpreadsheetImport = async (file: File | undefined) => {
    if (!active || !file) return;
    const imported = await parseStudentsFromSpreadsheet(file);
    onUpdateClass({
      ...active,
      students: [...active.students, ...imported],
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="font-bold text-slate-900">Classes</h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              placeholder="e.g. Grade 7 - Rizal"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              onClick={handleCreateClass}
              className="px-3 py-2 rounded-xl bg-[#0E7C4A] text-white font-semibold text-sm hover:bg-emerald-700"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {classes.map((c) => (
              <div
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`py-2.5 px-3 rounded-xl cursor-pointer flex items-center justify-between ${
                  c.id === active?.id ? 'bg-emerald-50 text-[#0E7C4A]' : 'hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="font-semibold text-sm">{c.name}</div>
                  <div className="text-xs text-slate-600">{c.students.length} students</div>
                </div>
                {classes.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteClass(c.id);
                    }}
                    className="p-1 text-slate-600 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="lg:col-span-8">
        {active ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900 text-lg">{active.name}</h3>
                <p className="text-xs text-slate-600">
                  {active.students.length} students · Student No. 01–99 matches bubble sheets
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setPasteMode(!pasteMode)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-[#0E7C4A] border border-emerald-200 text-xs font-semibold"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  Paste List
                </button>
                <button
                  onClick={downloadStudentTemplateExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Template
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  SF1 / Excel
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => handleSpreadsheetImport(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            {pasteMode && (
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 space-y-2">
                <p className="text-xs text-slate-600">
                  Paste one student per line (e.g., <code>01, Aquino, Bea, 109283746501</code> or
                  just names).
                </p>
                <textarea
                  rows={4}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm bg-white"
                  placeholder={'Aquino, Bea\nBautista, Carlo\nCruz, Dana'}
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setPasteMode(false)}
                    className="px-3 py-1 text-xs text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handlePasteStudents}
                    className="px-4 py-1.5 rounded-lg bg-[#0E7C4A] text-white text-xs font-semibold"
                  >
                    Add Students
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Student Name (Last, First)"
                value={singleName}
                onChange={(e) => setSingleName(e.target.value)}
                className="flex-1 min-w-[180px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="LRN / School ID (optional)"
                value={singleLrn}
                onChange={(e) => setSingleLrn(e.target.value)}
                className="w-48 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                onClick={handleAddSingle}
                className="px-4 py-2 rounded-xl bg-[#0E7C4A] text-white text-sm font-semibold hover:bg-emerald-700"
              >
                Add
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
              {active.students.filter((student) => student.is_active !== false).map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-emerald-50 text-[#0E7C4A] font-bold text-xs flex items-center justify-center">
                      {s.studentNo}
                    </span>
                    <div>
                      <div className="font-semibold text-slate-900">{s.name}</div>
                      {s.lrnOrId && (
                        <div className="text-xs text-slate-600">LRN / ID: {s.lrnOrId}</div>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      onUpdateClass({
                        ...active,
                          students: active.students.map((st) =>
                            st.id === s.id
                              ? { ...st, is_active: false, archived_at: new Date().toISOString() }
                              : st
                          ),
                      })
                    }
                    className="p-1.5 text-slate-600 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

/* ------------------------------- Print Sheets Hub ------------------------------- */
export const PrintSheetsView: React.FC<{
  exams: Exam[];
  classes: ClassGroup[];
  schoolName: string;
  initialExamId?: string;
}> = ({ exams, classes, schoolName, initialExamId }) => {
  const [selectedExamId, setSelectedExamId] = useState(initialExamId || exams[0]?.id || '');
  const exam = exams.find((e) => e.id === selectedExamId) || exams[0];
  const cls = classes.find((c) => c.id === exam?.classId);
  const [prefillNames, setPrefillNames] = useState(false);

  if (!exam) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
        Create an exam first to print bubble sheets.
      </div>
    );
  }

  const sheetsToPrint: { key: string; student?: Student }[] =
    prefillNames && cls && cls.students.length > 0
      ? cls.students.map((st) => ({ key: st.id, student: st }))
      : [{ key: 'blank', student: undefined }];

  const perPage = exam.sheet.perPage;

  // Group into pages of 1, 2, or 4 per page
  const pages: { key: string; student?: Student }[][] = [];
  if (perPage === 1) {
    for (const item of sheetsToPrint) pages.push([item]);
  } else {
    // If blank, fill page with 2 or 4 blank sheets so paper isn't wasted!
    const expanded: { key: string; student?: Student }[] =
      !prefillNames && sheetsToPrint.length === 1
        ? Array.from({ length: perPage }, (_, idx) => ({ key: `b_${idx}`, student: undefined }))
        : sheetsToPrint;
    for (let i = 0; i < expanded.length; i += perPage) {
      pages.push(expanded.slice(i, i + perPage));
    }
  }

  return (
    <div className="space-y-4">
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={exam.id}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold bg-white"
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.itemCount} items)
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={prefillNames}
              onChange={(e) => setPrefillNames(e.target.checked)}
              className="accent-[#0E7C4A]"
            />
            Pre-print student names &amp; Student No. ({cls?.students.length || 0})
          </label>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-600">
            Print at 100% / Actual Size · {exam.sheet.paperSize} · {perPage} per page
          </span>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0E7C4A] text-white font-semibold text-xs hover:bg-emerald-700"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      <div className="space-y-6">
        {pages.map((group, pageIdx) => (
          <div
            key={pageIdx}
            className={`bg-white rounded-2xl border border-slate-200 p-3 print-sheet-container ${
              pageIdx < pages.length - 1 ? 'print-page-break' : ''
            }`}
          >
            <div
              className={
                perPage === 4
                  ? 'grid grid-cols-2 gap-2'
                  : perPage === 2
                    ? 'grid grid-cols-2 gap-3'
                    : 'max-w-[740px] mx-auto'
              }
            >
              {group.map((entry) => (
                <div
                  key={entry.key}
                  className={
                    perPage > 1 ? 'border border-dashed border-slate-300 p-1 rounded' : ''
                  }
                >
                  <AnswerSheetSvg
                    exam={exam}
                    schoolName={schoolName || cls?.schoolName}
                    student={entry.student}
                    className="w-full h-auto"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ------------------------------- New / Edit Exam Modal ------------------------------- */
export const ExamFormModal: React.FC<{
  classes: ClassGroup[];
  initialExam?: Exam;
  teacherName: string;
  schoolHeadName: string;
  onSave: (exam: Exam) => void;
  onClose: () => void;
}> = ({ classes, initialExam, teacherName, schoolHeadName, onSave, onClose }) => {
  const [title, setTitle] = useState(initialExam?.title || '');
  const [classId, setClassId] = useState(initialExam?.classId || classes[0]?.id || '');
  const activeClass = classes.find((c) => c.id === classId) || classes[0];
  const [subject, setSubject] = useState(
    initialExam?.subject || activeClass?.subjects[0] || 'Science'
  );
  const [date, setDate] = useState(
    initialExam?.date || new Date().toISOString().slice(0, 10)
  );
  const [term, setTerm] = useState<TermKey>(initialExam?.term || 'T1');
  const [component, setComponent] = useState<GradeComponent>(
    initialExam?.component || 'ST1'
  );
  const [itemCount, setItemCount] = useState(initialExam?.itemCount || 40);
  const [passingRate, setPassingRate] = useState(initialExam?.passingRate || 75);

  const [sheetPreset, setSheetPreset] = useState<FormPreset>(
    initialExam?.sheet.preset || getDefaultSheetForItemCount(itemCount).preset
  );
  const [choices, setChoices] = useState<ChoiceMode>(
    initialExam?.sheet.choices || 'AD'
  );
  const [perPage, setPerPage] = useState<1 | 2 | 4>(
    initialExam?.sheet.perPage || getDefaultSheetForItemCount(itemCount).perPage
  );
  const [bubbleSize, setBubbleSize] = useState<BubbleSize>(
    initialExam?.sheet.bubbleSize || 'large'
  );
  const [paperSize, setPaperSize] = useState<PaperSize>(
    initialExam?.sheet.paperSize || 'A4'
  );
  const [columns, setColumns] = useState<number>(initialExam?.sheet.columns || 0);
  const [showHeaderInfo, setShowHeaderInfo] = useState<boolean>(
    initialExam?.sheet.showHeaderInfo ?? true
  );

  const [ttEnabled, setTtEnabled] = useState(initialExam?.testType.enabled || false);
  const [mcCount, setMcCount] = useState(initialExam?.testType.mc || 20);
  const [tfCount, setTfCount] = useState(initialExam?.testType.tf || 10);
  const [matchCount, setMatchCount] = useState(initialExam?.testType.matching || 10);

  const handleItemCountChange = (val: number) => {
    const clamped = Math.max(1, Math.min(choices === 'AF' ? 120 : 150, val));
    setItemCount(clamped);
    if (!initialExam && sheetPreset !== 'custom') {
      const def = getDefaultSheetForItemCount(clamped);
      setSheetPreset(def.preset);
      setPerPage(def.perPage);
      setBubbleSize(def.bubbleSize);
    }
  };

  const previewExam: Exam = {
    id: initialExam?.id || 'preview',
    title: title || 'Sample Exam',
    classId,
    subject,
    date,
    term,
    component,
    itemCount,
    testType: { enabled: ttEnabled, mc: mcCount, tf: tfCount, matching: matchCount },
    sheet: {
      preset: sheetPreset,
      choices,
      paperSize,
      perPage,
      bubbleSize,
      columns,
      showHeaderInfo,
    },
    passingRate,
    activeSetCount: 1,
    keysBySet: initialExam?.keysBySet || { A: [], B: [], C: [], D: [] },
    competencies: initialExam?.competencies || [],
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const resizeKey = (prev: Exam['keysBySet']['A'] = []) =>
      Array.from({ length: itemCount }, (_, idx) => {
        const i = idx + 1;
        return (
          prev.find((k) => k.item === i) || {
            item: i,
            answers: [],
            points: 1,
            bonus: false,
          }
        );
      });

    onSave({
      ...previewExam,
      id: initialExam?.id || createRecordId(),
      title: title.trim(),
      keysBySet: {
        A: resizeKey(initialExam?.keysBySet.A),
        B: resizeKey(initialExam?.keysBySet.B),
        C: resizeKey(initialExam?.keysBySet.C),
        D: resizeKey(initialExam?.keysBySet.D),
      },
      preparedBy: initialExam?.preparedBy || teacherName,
      notedBy: initialExam?.notedBy || schoolHeadName,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-xl border border-slate-200 overflow-hidden my-auto">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-bold text-lg text-slate-900">
            {initialExam ? 'Edit Exam' : 'New Exam'}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Exam Title
                </label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Science Q2 Summative 1"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Term</label>
                <select
                  value={term}
                  onChange={(e) => setTerm(e.target.value as TermKey)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="T1">Term 1</option>
                  <option value="T2">Term 2</option>
                  <option value="T3">Term 3</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Class Record Component
                </label>
                <select
                  value={component}
                  onChange={(e) => setComponent(e.target.value as GradeComponent)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="WW">Written / Oral Work</option>
                  <option value="PT">Performance Task</option>
                  <option value="ST1">Summative Test 1</option>
                  <option value="ST2">Summative Test 2</option>
                  <option value="TE">Term Exam</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Items (1–{choices === 'AF' ? 120 : 150})
                </label>
                <input
                  type="number"
                  min={1}
                  max={choices === 'AF' ? 120 : 150}
                  value={itemCount}
                  onChange={(e) => handleItemCountChange(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            {/* Custom Sheet Options */}
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-3 text-xs">
              <div className="font-bold text-slate-800">Answer Sheet Layout</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-slate-600 mb-1">Form</label>
                  <select
                    value={sheetPreset}
                    onChange={(e) => {
                      const p = e.target.value as FormPreset;
                      setSheetPreset(p);
                      if (p === 'form50q') setPerPage(4);
                      else if (p === 'form20' || p === 'form30' || p === 'form40') setPerPage(2);
                      else if (p === 'form50' || p === 'form100') setPerPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                  >
                    <option value="form20">Form 20 (2/page)</option>
                    <option value="form30">Form 30 (2/page)</option>
                    <option value="form40">Form 40 (2/page)</option>
                    <option value="form50">Form 50 (Full)</option>
                    <option value="form50q">Form 50 (4/page)</option>
                    <option value="form100">Form 100</option>
                    <option value="custom">Custom Sheet</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Choices</label>
                  <select
                    value={choices}
                    onChange={(e) => setChoices(e.target.value as ChoiceMode)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                  >
                    <option value="TF">Tama / Mali (T/F)</option>
                    <option value="AC">A–C</option>
                    <option value="AD">A–D</option>
                    <option value="AE">A–E</option>
                    <option value="AF">A–F</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Per Page</label>
                  <select
                    value={perPage}
                    onChange={(e) => setPerPage(Number(e.target.value) as 1 | 2 | 4)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                  >
                    <option value={1}>1 (Full page)</option>
                    <option value={2}>2 (Half page)</option>
                    <option value={4}>4 (1/4 page)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Bubble Size</label>
                  <select
                    value={bubbleSize}
                    onChange={(e) => setBubbleSize(e.target.value as BubbleSize)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                  >
                    <option value="small">Maliit (3.2 mm)</option>
                    <option value="medium">Karaniwan (3.8 mm)</option>
                    <option value="large">Malaki (4.4 mm)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Columns</label>
                  <select
                    value={columns}
                    onChange={(e) => setColumns(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                  >
                    <option value={0}>Auto</option>
                    <option value={2}>2 Columns</option>
                    <option value={3}>3 Columns</option>
                    <option value={4}>4 Columns</option>
                    <option value={5}>5 Columns</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Bond Paper</label>
                  <select
                    value={paperSize}
                    onChange={(e) => setPaperSize(e.target.value as PaperSize)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                  >
                    <option value="A4">A4</option>
                    <option value="Short">Short</option>
                    <option value="Long">Long</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showHeaderInfo}
                    onChange={(e) => setShowHeaderInfo(e.target.checked)}
                    className="accent-[#0E7C4A]"
                  />
                  Show school, subject &amp; exam at top
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ttEnabled}
                    onChange={(e) => setTtEnabled(e.target.checked)}
                    className="accent-[#0E7C4A]"
                  />
                  Split by Type of Test (MC / T-F / Matching)
                </label>
              </div>

              {ttEnabled && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-slate-600">Multiple Choice</label>
                    <input
                      type="number"
                      min={0}
                      value={mcCount}
                      onChange={(e) => setMcCount(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600">True or False</label>
                    <input
                      type="number"
                      min={0}
                      value={tfCount}
                      onChange={(e) => setTfCount(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600">Matching</label>
                    <input
                      type="number"
                      min={0}
                      value={matchCount}
                      onChange={(e) => setMatchCount(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 bg-white"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E7C4A] text-white text-sm font-semibold hover:bg-emerald-700"
              >
                Save Exam
              </button>
            </div>
          </div>

          {/* Live Sheet Preview */}
          <div className="lg:col-span-5 bg-slate-50 rounded-2xl border border-slate-200 p-3 flex flex-col items-center">
            <div className="text-xs font-semibold text-slate-600 mb-2">
              Live Answer Sheet Preview
            </div>
            <div className="w-full max-w-[270px] border border-slate-300 rounded shadow-xs overflow-hidden bg-white">
              <AnswerSheetSvg exam={previewExam} schoolName={activeClass?.schoolName} />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ------------------------------- Settings & Backup Modal ------------------------------- */
export const SettingsModal: React.FC<{
  settings: AppSettings;
  pendingSyncCount: number;
  isSyncing: boolean;
  hasSchoolSession: boolean;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onExportBackup: (passphrase: string) => Promise<string>;
  onImportBackup: (json: string, passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  onSyncNow: (email: string, password: string, passphrase: string) => Promise<void>;
  onResetDemo: () => void;
  onLockNow: () => void;
  onClose: () => void;
}> = ({
  settings,
  pendingSyncCount,
  isSyncing,
  hasSchoolSession,
  onUpdate,
  onExportBackup,
  onImportBackup,
  onSyncNow,
  onResetDemo,
  onLockNow,
  onClose,
}) => {
  const [newPin, setNewPin] = useState('');
  const [msg, setMsg] = useState('');
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [serverEmail, setServerEmail] = useState('');
  const [serverPassword, setServerPassword] = useState('');
  const serverUrl = settings.schoolServerUrl?.trim() || '';
  let serverUrlError = '';
  if (serverUrl) {
    try {
      const parsed = new URL(serverUrl);
      const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
      if ((parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && localHost)) ||
        parsed.username || parsed.password || parsed.search || parsed.hash) {
        serverUrlError = 'Use an HTTPS URL (HTTP is allowed only for localhost development); do not include credentials or query values.';
      }
    } catch {
      serverUrlError = 'Enter a complete server URL, such as https://school.example.edu.';
    }
  }
  const googleClientId = settings.googleClientId?.trim() || '';
  const googleClientIdError = googleClientId && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(googleClientId)
    ? 'Enter a valid Google OAuth client ID.'
    : '';

  const handleDownloadBackup = async () => {
    try {
      const backup = await onExportBackup(backupPassphrase);
      const url = URL.createObjectURL(new Blob([backup], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `BantayAral_Encrypted_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg('Encrypted backup downloaded. Keep your passphrase safe; it cannot be recovered.');
    } catch (error) {
      setMsg(error instanceof Error ? error.message : 'Backup export failed.');
    }
  };

  const handleRestore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const res = await onImportBackup(text, backupPassphrase);
      setMsg(res.ok ? 'Backup restored successfully!' : res.error || 'Restore failed.');
    } catch (error) {
      setMsg(error instanceof Error ? error.message : 'Backup restore failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] shadow-xl border border-slate-200 overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Settings &amp; Backup</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm overflow-y-auto">
          <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#0E7C4A] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-slate-900">Storage &amp; Sync Setup</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Your device database is always the working copy. Choose whether to keep it local or sync an encrypted copy.
                </p>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {([
                { mode: 'local', title: 'Local Device', icon: HardDrive, description: 'Offline IndexedDB storage' },
                { mode: 'drive', title: 'Google Drive', icon: Cloud, description: 'Encrypted snapshot sync' },
                { mode: 'school', title: 'School Server', icon: Server, description: 'LAN sync with role-scoped API' },
              ] as const).map(({ mode, title, icon: Icon, description }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdate({ storageMode: mode })}
                  className={`rounded-xl border p-3 text-left ${
                    (settings.storageMode || 'local') === mode
                      ? 'border-[#0E7C4A] bg-white ring-1 ring-[#0E7C4A]'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4 text-[#0E7C4A]" />
                  <span className="mt-2 block text-xs font-bold text-slate-800">{title}</span>
                  <span className="mt-1 block text-[11px] text-slate-600">{description}</span>
                </button>
              ))}
            </div>

            {settings.storageMode === 'drive' && (
              <div className="space-y-2 rounded-lg bg-white p-3 border border-slate-200">
                <label className="block text-xs font-semibold text-slate-600">
                  Google OAuth Client ID
                  <input
                    type="text"
                    value={settings.googleClientId || ''}
                    aria-invalid={Boolean(googleClientIdError)}
                    aria-describedby={googleClientIdError ? 'google-client-id-error' : 'google-client-id-help'}
                    onChange={(event) => onUpdate({ googleClientId: event.target.value })}
                    placeholder="xxxx.apps.googleusercontent.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                  />
                </label>
                {googleClientIdError
                  ? <p id="google-client-id-error" role="alert" className="text-xs font-semibold text-rose-800">{googleClientIdError}</p>
                  : <p id="google-client-id-help" className="text-[11px] text-slate-600">
                  Uses Google&apos;s <code>drive.file</code> scope. Snapshots are AES-256-GCM encrypted before upload.
                  After the first manual sync, changes sync automatically while this tab is open; the passphrase stays in memory only.
                </p>}
              </div>
            )}

            {settings.storageMode === 'school' && (
              <div className="grid gap-2 rounded-lg bg-white p-3 border border-slate-200 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">
                  School server URL
                  <input
                    type="url"
                    value={settings.schoolServerUrl || ''}
                    aria-invalid={Boolean(serverUrlError)}
                    aria-describedby={serverUrlError ? 'school-server-url-error' : 'school-server-url-help'}
                    onChange={(event) => onUpdate({ schoolServerUrl: event.target.value })}
                    placeholder="https://bantayaral.local"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                  />
                </label>
                {serverUrlError
                  ? <p id="school-server-url-error" role="alert" className="text-xs font-semibold text-rose-800 sm:col-span-2">{serverUrlError}</p>
                  : <p id="school-server-url-help" className="text-[11px] text-slate-600 sm:col-span-2">
                  Use an HTTPS address for sign-in. After signing in once, local changes sync in the background while this tab is open; the session token stays in memory until it expires.
                </p>}
                <label className="block text-xs font-semibold text-slate-600">
                  Account email
                  <input
                    type="email"
                    autoComplete="username"
                    value={serverEmail}
                    onChange={(event) => setServerEmail(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-600">
                  Password
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={serverPassword}
                    onChange={(event) => setServerPassword(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
                  />
                </label>
              </div>
            )}

            {settings.storageMode !== 'local' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 border border-slate-200">
                <div className="text-xs text-slate-600">
                  <strong>{pendingSyncCount}</strong> pending local changes
                  <span className="block text-[11px] text-slate-600">
                    Last synced: {settings.lastSyncedAt ? new Date(settings.lastSyncedAt).toLocaleString() : 'Never'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={
                    isSyncing ||
                    (settings.storageMode === 'school' &&
                      (!settings.schoolServerUrl || Boolean(serverUrlError) ||
                        (!hasSchoolSession && (!serverEmail || !serverPassword)))) ||
                    (settings.storageMode === 'drive' &&
                      (!settings.googleClientId || Boolean(googleClientIdError) || backupPassphrase.length < 12))
                  }
                  onClick={async () => {
                    try {
                      await onSyncNow(serverEmail, serverPassword, backupPassphrase);
                      setMsg('Sync completed.');
                    } catch (error) {
                      setMsg(error instanceof Error ? error.message : 'Sync failed.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7C4A] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  {isSyncing ? 'Syncing…' : 'Sync Now'}
                </button>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                School Name
              </label>
              <input
                type="text"
                value={settings.schoolName}
                onChange={(e) => onUpdate({ schoolName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Teacher (Prepared by)
                </label>
                <input
                  type="text"
                  value={settings.teacherName}
                  onChange={(e) => onUpdate({ teacherName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  School Head (Noted by)
                </label>
                <input
                  type="text"
                  value={settings.schoolHeadName}
                  onChange={(e) => onUpdate({ schoolHeadName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
          </div>

          {/* PIN Lock */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-800">
                <Lock className="w-4 h-4 text-[#0E7C4A]" />
                PIN Lock
              </div>
              {settings.pinEnabled && (
                <button
                  onClick={() => onUpdate({ pinEnabled: false, pinHash: '' })}
                  className="text-xs text-rose-700 font-semibold hover:underline"
                >
                  Disable PIN
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                maxLength={6}
                placeholder="Enter 4-6 digit PIN"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
              />
              <button
                onClick={() => {
                  if (newPin.length >= 4) {
                    onUpdate({ pinEnabled: true, pinHash: btoa(newPin) });
                    setNewPin('');
                    setMsg('PIN lock enabled!');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0E7C4A] text-white text-xs font-semibold"
              >
                Set PIN
              </button>
              {settings.pinEnabled && (
                <button
                  onClick={() => {
                    onClose();
                    onLockNow();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                >
                  Lock Now
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-600">
              Recovery Code: <strong className="font-mono">{settings.recoveryCode}</strong>
            </div>
          </div>

          {/* Encrypted Backup & Restore */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Backup passphrase (at least 12 characters)
              <input
                type="password"
                autoComplete="new-password"
                value={backupPassphrase}
                onChange={(event) => setBackupPassphrase(event.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </label>
            <p className="text-[11px] text-slate-600">
              Required to encrypt or restore a backup and for Google Drive sync. If lost, the backup cannot be decrypted.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={handleDownloadBackup}
              disabled={backupPassphrase.length < 12}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0E7C4A] text-xs font-semibold disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Backup Data (.json)
            </button>
            <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-50">
              <Upload className="w-4 h-4" />
              Restore Backup
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  void handleRestore(e.target.files?.[0]);
                  e.currentTarget.value = '';
                }}
              />
            </label>
            <button
              onClick={() => {
                onResetDemo();
                setMsg('Sample data restored.');
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Missing Sample Data
            </button>
          </div>

          {msg && (
            <div className="text-xs text-[#0E7C4A] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {msg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------- PIN Lock Overlay ------------------------------- */
export const PinLockScreen: React.FC<{
  onUnlockPin: (pin: string) => boolean;
  onUnlockRecovery: (code: string) => boolean;
}> = ({ onUnlockPin, onUnlockRecovery }) => {
  const [pin, setPin] = useState('');
  const [recovery, setRecovery] = useState('');
  const [showRecovery, setShowRecovery] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (showRecovery) {
      if (!onUnlockRecovery(recovery)) setErr('Invalid recovery code.');
    } else {
      if (!onUnlockPin(pin)) setErr('Incorrect PIN.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8 max-w-sm w-full text-center space-y-4"
      >
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#0E7C4A] flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">BantayAral Locked</h2>
          <p className="text-xs text-slate-600 mt-1">
            Enter your PIN to view student scores &amp; class records.
          </p>
        </div>

        {showRecovery ? (
          <input
            type="text"
            placeholder="Recovery Code (e.g. CHK-XXXXXX)"
            value={recovery}
            onChange={(e) => {
              setRecovery(e.target.value);
              setErr('');
            }}
            className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center font-mono text-sm"
          />
        ) : (
          <input
            type="password"
            placeholder="Enter PIN"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              setErr('');
            }}
            className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center tracking-widest text-lg"
          />
        )}

        {err && <div className="text-xs text-rose-700 font-semibold">{err}</div>}

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-[#0E7C4A] text-white font-semibold text-sm hover:bg-emerald-700"
        >
          Unlock
        </button>

        <button
          type="button"
          onClick={() => {
            setShowRecovery(!showRecovery);
            setErr('');
          }}
          className="text-xs text-slate-600 hover:underline"
        >
          {showRecovery ? 'Use PIN instead' : 'Forgot PIN? Use recovery code'}
        </button>
      </form>
    </div>
  );
};
