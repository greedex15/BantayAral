import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  ScanLine,
  SlidersHorizontal,
  Trash2,
  FileEdit,
} from 'lucide-react';
import {
  ClassGroup,
  Exam,
  GradeComponent,
  ManualActivity,
  ScannedPaper,
  SubjectGradeConfig,
  TermKey,
  TransmutationMode,
} from '../types';
import {
  computeTermGrades,
  DEFAULT_SUBJECT_CONFIG,
  getGradeDescriptor,
  SUBJECT_WEIGHT_PRESETS,
} from '../lib/deped';
import { exportClassRecordToExcel } from '../lib/keyParser';
import { createRecordId } from '../lib/ids';

interface ClassRecordViewProps {
  classes: ClassGroup[];
  exams: Exam[];
  papers: ScannedPaper[];
  activities: ManualActivity[];
  subjectConfigs: Record<string, SubjectGradeConfig>;
  onUpdateClass: (cls: ClassGroup) => void;
  onSetSubjectConfig: (key: string, cfg: SubjectGradeConfig) => void;
  onAddActivity: (act: ManualActivity) => void;
  onUpdateActivityScores: (actId: string, scores: Record<string, number | null>) => void;
  onDeleteActivity: (actId: string) => void;
}

export const ClassRecordView: React.FC<ClassRecordViewProps> = ({
  classes,
  exams,
  papers,
  activities,
  subjectConfigs,
  onUpdateClass,
  onSetSubjectConfig,
  onAddActivity,
  onUpdateActivityScores,
  onDeleteActivity,
}) => {
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const cls = classes.find((c) => c.id === selectedClassId) || classes[0];
  const [selectedSubject, setSelectedSubject] = useState(
    cls?.subjects[0] || 'Science 6'
  );
  const [termTab, setTermTab] = useState<TermKey | 'FINAL'>('T1');
  const [studentPage, setStudentPage] = useState(0);
  const [showGradeSettings, setShowGradeSettings] = useState(false);
  const [showNewSubject, setShowNewSubject] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');

  // Add manual activity modal
  const [addingComp, setAddingComp] = useState<GradeComponent | null>(null);
  const [actTitle, setActTitle] = useState('');
  const [actHps, setActHps] = useState(20);
  const [editingActId, setEditingActId] = useState<string | null>(null);

  if (!cls) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
        Create a class first to view its DepEd Class Record.
      </div>
    );
  }

  const pageStudents = cls.students.slice(studentPage * 50, (studentPage + 1) * 50);
  const studentPageControls = cls.students.length > 50 ? (
    <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
      <span className="text-xs text-slate-700">Students {studentPage * 50 + 1}–{Math.min((studentPage + 1) * 50, cls.students.length)} of {cls.students.length}</span>
      <div className="flex gap-2">
        <button type="button" disabled={studentPage === 0} onClick={() => setStudentPage((page) => Math.max(0, page - 1))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Previous</button>
        <button type="button" disabled={(studentPage + 1) * 50 >= cls.students.length} onClick={() => setStudentPage((page) => page + 1)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Next</button>
      </div>
    </div>
  ) : null;

  const activeSubject = cls.subjects.includes(selectedSubject)
    ? selectedSubject
    : cls.subjects[0] || 'General';

  const cfgKey = `${cls.id}::${activeSubject}`;
  const config = subjectConfigs[cfgKey] || DEFAULT_SUBJECT_CONFIG;

  const subjectExams = exams.filter(
    (e) => e.classId === cls.id && e.subject === activeSubject
  );
  const subjectActivities = activities.filter(
    (a) => a.classId === cls.id && a.subject === activeSubject
  );

  const term1Grades = computeTermGrades(
    cls.students,
    subjectExams.filter((e) => e.term === 'T1'),
    papers,
    subjectActivities.filter((a) => a.term === 'T1'),
    config
  );
  const term2Grades = computeTermGrades(
    cls.students,
    subjectExams.filter((e) => e.term === 'T2'),
    papers,
    subjectActivities.filter((a) => a.term === 'T2'),
    config
  );
  const term3Grades = computeTermGrades(
    cls.students,
    subjectExams.filter((e) => e.term === 'T3'),
    papers,
    subjectActivities.filter((a) => a.term === 'T3'),
    config
  );

  const currentGrades =
    termTab === 'T1' ? term1Grades : termTab === 'T2' ? term2Grades : term3Grades;

  const currentTermExams =
    termTab === 'FINAL' ? [] : subjectExams.filter((e) => e.term === termTab);
  const currentTermActivities =
    termTab === 'FINAL' ? [] : subjectActivities.filter((a) => a.term === termTab);

  const handleAddSubject = () => {
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    if (!cls.subjects.includes(trimmed)) {
      onUpdateClass({ ...cls, subjects: [...cls.subjects, trimmed] });
    }
    setSelectedSubject(trimmed);
    setNewSubjectName('');
    setShowNewSubject(false);
  };

  const handleCreateActivity = () => {
    if (!addingComp || !actTitle.trim() || termTab === 'FINAL') return;
    const act: ManualActivity = {
      id: createRecordId(),
      classId: cls.id,
      subject: activeSubject,
      term: termTab,
      component: addingComp,
      title: actTitle.trim(),
      date: new Date().toISOString().slice(0, 10),
      hps: Math.max(1, actHps),
      scores: {},
    };
    onAddActivity(act);
    setAddingComp(null);
    setActTitle('');
    setEditingActId(act.id);
  };

  const editingActivity = subjectActivities.find((a) => a.id === editingActId) || null;

  const renderComponentCard = (
    comp: GradeComponent,
    title: string,
    weightText: string
  ) => {
    const compExams = currentTermExams.filter((e) => e.component === comp);
    const compActs = currentTermActivities.filter((a) => a.component === comp);

    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-slate-900 text-sm">
            {title} · <span className="text-slate-600 font-semibold">{weightText}</span>
          </h4>
          <button
            onClick={() => {
              setAddingComp(comp);
              setActTitle(`${title} ${compActs.length + 1}`);
              setActHps(20);
            }}
            className="text-xs font-semibold text-[#0E7C4A] hover:underline flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Gawain
          </button>
        </div>

        {compExams.length === 0 && compActs.length === 0 ? (
          <p className="text-xs text-slate-600">No activities or scanned exams yet.</p>
        ) : (
          <div className="space-y-2">
            {compExams.map((ex) => {
              const exPapers = papers.filter((p) => p.examId === ex.id);
              const hps = ex.keysBySet.A.reduce((s, k) => s + k.points, 0) || ex.itemCount;
              return (
                <div
                  key={ex.id}
                  className="flex items-center justify-between text-xs bg-emerald-50/50 border border-emerald-100 rounded-xl px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <ScanLine className="w-4 h-4 text-[#0E7C4A] shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">{ex.title}</div>
                      <div className="text-slate-600">
                        {ex.component} · {ex.date} · {exPapers.length}/{cls.students.length} na-scan · HPS {hps}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[#0E7C4A]">Auto-synced</span>
                </div>
              );
            })}

            {compActs.map((act) => {
              const scoredCount = Object.values(act.scores).filter(
                (v) => typeof v === 'number'
              ).length;
              return (
                <div
                  key={act.id}
                  className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <FileEdit className="w-4 h-4 text-slate-600 shrink-0" />
                    <div>
                      <div className="font-semibold text-slate-900">{act.title}</div>
                      <div className="text-slate-600">
                        {act.component} · {act.date} · {scoredCount}/{cls.students.length} may score · HPS {act.hps}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setEditingActId(act.id)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Scores
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${act.title}`}
                      onClick={() => onDeleteActivity(act.id)}
                      className="p-2 text-rose-700 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">Class Record</h2>
            <p className="text-xs text-slate-600">
              DepEd DO 015, s. 2026 &amp; DO 8, s. 2015 · Scanned exams populate automatically
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={cls.id}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                exportClassRecordToExcel(
                  cls,
                  activeSubject,
                  subjectExams,
                  papers,
                  subjectActivities,
                  config
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0E7C4A] text-xs font-semibold hover:bg-emerald-100"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel Class Record
            </button>
          </div>
        </div>

        {/* Subject Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {cls.subjects.map((sub) => (
            <button
              key={sub}
              onClick={() => setSelectedSubject(sub)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                sub === activeSubject
                  ? 'bg-emerald-100 border-emerald-300 text-[#0E7C4A]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {sub}
            </button>
          ))}
          {showNewSubject ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder="Subject name"
                className="rounded-full border border-slate-300 px-3 py-1 text-xs"
              />
              <button
                onClick={handleAddSubject}
                className="px-3 py-1 rounded-full bg-[#0E7C4A] text-white text-xs font-semibold"
              >
                Add
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowNewSubject(true)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold border border-dashed border-slate-300 text-slate-600 hover:border-[#0E7C4A] hover:text-[#0E7C4A]"
            >
              + Subject
            </button>
          )}
        </div>

        {/* Term Tabs */}
        <div className="flex flex-wrap gap-2">
          {(['T1', 'T2', 'T3', 'FINAL'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTermTab(t)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold border transition ${
                termTab === t
                  ? 'bg-[#0E7C4A] border-[#0E7C4A] text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t === 'T1'
                ? 'Term 1'
                : t === 'T2'
                  ? 'Term 2'
                  : t === 'T3'
                    ? 'Term 3'
                    : 'Final Grade'}
            </button>
          ))}
        </div>
      </div>

      {/* Ayos ng Grade Summary Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-slate-900 text-sm">Ayos ng grade</h3>
          <button
            onClick={() => setShowGradeSettings(!showGradeSettings)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C4A] hover:underline"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {showGradeSettings ? 'Close' : 'Baguhin'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-slate-600">
          <div>
            WW · PT · EX:{' '}
            <strong className="text-slate-900">
              {config.wwWeight}% · {config.ptWeight}% · {config.exWeight}%
            </strong>
          </div>
          <div>
            Examinations:{' '}
            <strong className="text-slate-900">
              ST1 {config.st1Split}% · ST2 {config.st2Split}% · TE {config.teSplit}%
            </strong>
          </div>
          <div>
            Transmutation:{' '}
            <strong className="text-slate-900">
              {config.transmutation === 'do015_adjusted'
                ? 'Adjusted DO 015, SY 2026–2027 (70 = 75)'
                : config.transmutation === 'do8_2015'
                  ? 'DO 8, s. 2015 (60 = 75)'
                  : 'No Transmutation (SY 2027–2028)'}
            </strong>
          </div>
        </div>

        {showGradeSettings && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap gap-2">
              {SUBJECT_WEIGHT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() =>
                    onSetSubjectConfig(cfgKey, {
                      ...config,
                      wwWeight: p.ww,
                      ptWeight: p.pt,
                      exWeight: p.ex,
                    })
                  }
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium hover:bg-emerald-50 hover:border-emerald-300"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">WW %</label>
                <input
                  type="number"
                  value={config.wwWeight}
                  onChange={(e) =>
                    onSetSubjectConfig(cfgKey, { ...config, wwWeight: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">PT %</label>
                <input
                  type="number"
                  value={config.ptWeight}
                  onChange={(e) =>
                    onSetSubjectConfig(cfgKey, { ...config, ptWeight: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Exam %</label>
                <input
                  type="number"
                  value={config.exWeight}
                  onChange={(e) =>
                    onSetSubjectConfig(cfgKey, { ...config, exWeight: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Transmutation</label>
                <select
                  value={config.transmutation}
                  onChange={(e) =>
                    onSetSubjectConfig(cfgKey, {
                      ...config,
                      transmutation: e.target.value as TransmutationMode,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                >
                  <option value="do015_adjusted">DO 015 Adjusted (70 = 75)</option>
                  <option value="none">No Transmutation (Raw)</option>
                  <option value="do8_2015">DO 8, s. 2015 (60 = 75)</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Activities + Grades */}
      {termTab !== 'FINAL' ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {renderComponentCard('WW', 'Written / Oral Works', `${config.wwWeight}%`)}
            {renderComponentCard('PT', 'Performance Tasks', `${config.ptWeight}%`)}
            {renderComponentCard(
              'ST1',
              'Summative Test 1',
              `${config.exWeight}% (ST1 ${config.st1Split}%)`
            )}
            {renderComponentCard(
              'ST2',
              'Summative Test 2',
              `${config.exWeight}% (ST2 ${config.st2Split}%)`
            )}
            <div className="lg:col-span-2">
              {renderComponentCard(
                'TE',
                'Term Exam',
                `${config.exWeight}% (TE ${config.teSplit}%)`
              )}
            </div>
          </div>

          {/* Add Manual Activity Modal */}
          {addingComp && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Activity Title ({addingComp})
                </label>
                <input
                  type="text"
                  value={actTitle}
                  onChange={(e) => setActTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
              <div className="w-28">
                <label className="block text-xs font-semibold text-slate-700 mb-1">HPS</label>
                <input
                  type="number"
                  min={1}
                  value={actHps}
                  onChange={(e) => setActHps(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setAddingComp(null)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateActivity}
                  className="px-4 py-2 rounded-xl bg-[#0E7C4A] text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  Create &amp; Enter Scores
                </button>
              </div>
            </div>
          )}

          {/* Inline Score Editor for selected manual activity */}
          {editingActivity && (
            <div className="bg-white rounded-2xl border-2 border-[#0E7C4A] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    Enter Scores: {editingActivity.title} (HPS: {editingActivity.hps})
                  </h4>
                  <p className="text-xs text-slate-600">
                    Leave blank if the student has no score yet.
                  </p>
                </div>
                <button
                  onClick={() => setEditingActId(null)}
                  className="px-3 py-1.5 rounded-lg bg-[#0E7C4A] text-white text-xs font-semibold"
                >
                  Done
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {pageStudents.map((st) => {
                  const val = editingActivity.scores[st.id];
                  return (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-2 border border-slate-200 rounded-xl px-3 py-2"
                    >
                      <span className="text-xs font-medium text-slate-800 truncate">
                        {st.studentNo}. {st.name}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={editingActivity.hps}
                        value={val ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const num = raw === '' ? null : Math.min(editingActivity.hps, Math.max(0, Number(raw)));
                          onUpdateActivityScores(editingActivity.id, {
                            ...editingActivity.scores,
                            [st.id]: num,
                          });
                        }}
                        placeholder="0"
                        className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs text-right font-semibold"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Grades Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">
                Grades · {termTab === 'T1' ? 'Term 1' : termTab === 'T2' ? 'Term 2' : 'Term 3'}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 text-left">No.</th>
                    <th className="py-2.5 px-4 text-left">Pangalan</th>
                    <th className="py-2.5 px-3 text-right">WW PS</th>
                    <th className="py-2.5 px-3 text-right">PT PS</th>
                    <th className="py-2.5 px-3 text-right">Exam PS</th>
                    <th className="py-2.5 px-4 text-right">Initial</th>
                    <th className="py-2.5 px-4 text-right">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {currentGrades.slice(studentPage * 50, (studentPage + 1) * 50).map((g) => (
                    <tr key={g.studentId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-800">{g.studentNo}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{g.name}</div>
                        {g.missingCount > 0 && (
                          <div className="text-[11px] text-sky-700">
                            {g.missingCount} walang score
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-slate-600">
                        {g.wwHps > 0 ? g.wwPS.toFixed(1) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-slate-600">
                        {g.ptHps > 0 ? g.ptPS.toFixed(1) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-slate-600">
                        {g.exPS > 0 ? g.exPS.toFixed(1) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-700">
                        {g.initialGrade.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div
                          className={`font-extrabold text-base ${
                            g.termGrade === 0
                              ? 'text-slate-600'
                              : g.passing
                                ? 'text-[#0E7C4A]'
                                : 'text-rose-700'
                          }`}
                        >
                          {g.termGrade || '—'}
                        </div>
                        <div className="text-[11px] text-slate-600">{g.descriptor}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {studentPageControls}
          </div>
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-sm">Final Grade Summary</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 text-left">No.</th>
                  <th className="py-2.5 px-4 text-left">Student Name</th>
                  <th className="py-2.5 px-4 text-right">Term 1</th>
                  <th className="py-2.5 px-4 text-right">Term 2</th>
                  <th className="py-2.5 px-4 text-right">Term 3</th>
                  <th className="py-2.5 px-4 text-right">Final Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageStudents.map((st, pageIndex) => {
                  const idx = studentPage * 50 + pageIndex;
                  const g1 = term1Grades[idx]?.termGrade || 0;
                  const g2 = term2Grades[idx]?.termGrade || 0;
                  const g3 = term3Grades[idx]?.termGrade || 0;
                  const active = [g1, g2, g3].filter((g) => g > 0);
                  const fin =
                    active.length > 0
                      ? Math.round(active.reduce((a, b) => a + b, 0) / active.length)
                      : 0;
                  const desc = getGradeDescriptor(fin, config.transmutation);
                  return (
                    <tr key={st.id}>
                      <td className="py-3 px-4 font-bold">{st.studentNo}</td>
                      <td className="py-3 px-4 font-semibold">{st.name}</td>
                      <td className="py-3 px-4 text-right">{g1 || '—'}</td>
                      <td className="py-3 px-4 text-right">{g2 || '—'}</td>
                      <td className="py-3 px-4 text-right">{g3 || '—'}</td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`font-extrabold ${
                            fin === 0
                              ? 'text-slate-600'
                              : desc.passing
                                ? 'text-[#0E7C4A]'
                                : 'text-rose-700'
                          }`}
                        >
                          {fin || '—'}
                        </span>
                        {fin > 0 && (
                          <div className="text-[11px] text-slate-600">{desc.label}</div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {studentPageControls}
        </div>
      )}
    </div>
  );
};
