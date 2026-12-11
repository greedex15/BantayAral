import * as XLSX from 'xlsx';
import {
  AnswerKeyEntry,
  ChoiceMode,
  ClassGroup,
  Exam,
  ManualActivity,
  ScannedPaper,
  Student,
  SubjectGradeConfig,
  TermKey,
} from '../types';
import {
  computeItemAnalysis,
  computeTermGrades,
  getChoicesForMode,
  getDepEdMasteryLevel,
  transmuteGrade,
} from './deped';
import { createRecordId } from './ids';

/**
 * Smart parser for pasted Answer Keys from Word, Excel, or Messenger.
 * Supports:
 * - "ABCDA..."
 * - "1. A", "1) B/C", "1. BONUS", "1. T", "2. Tama", "3. Mali"
 * - Skips section headers like "Test II. True or False"
 */
export function parsePastedAnswerKey(
  rawText: string,
  itemCount: number,
  choiceMode: ChoiceMode,
  existing: AnswerKeyEntry[]
): { entries: AnswerKeyEntry[]; warnings: string[]; parsedCount: number } {
  const validChoices = getChoicesForMode(choiceMode);
  const warnings: string[] = [];

  const normalizeToken = (tok: string): string | null => {
    const clean = tok.trim().toUpperCase();
    if (clean === 'TAMA' || clean === 'TRUE' || clean === 'T') {
      return validChoices.includes('T') ? 'T' : 'A';
    }
    if (clean === 'MALI' || clean === 'FALSE' || clean === 'F') {
      return validChoices.includes('F') ? 'F' : validChoices.includes('B') ? 'B' : null;
    }
    if (validChoices.includes(clean)) return clean;
    return null;
  };

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedMap = new Map<number, { answers: string[]; bonus: boolean }>();

  // Check if single continuous string like "ABCDATFFT..."
  const compact = rawText.replace(/[\s,;|.-]+/g, '').toUpperCase();
  if (
    lines.length <= 2 &&
    /^[A-FTM]+$/.test(compact) &&
    compact.length >= Math.min(3, itemCount) &&
    !/^\d/.test(rawText.trim())
  ) {
    for (let i = 0; i < Math.min(itemCount, compact.length); i++) {
      const ch = normalizeToken(compact[i]);
      if (ch) {
        parsedMap.set(i + 1, { answers: [ch], bonus: false });
      } else {
        warnings.push(`Item ${i + 1}: "${compact[i]}" not valid for ${choiceMode}`);
      }
    }
  } else {
    let seqIndex = 1;
    for (const line of lines) {
      // Skip section headers like "Test I. Multiple Choice" or "Part II: True or False"
      if (/^(test|part|section|direc|panuto)/i.test(line)) continue;

      // Match "12. A" or "12) B or C" or "12 - BONUS"
      const numMatch = line.match(/^(\d{1,3})\s*[.):\-\s]\s*(.+)$/);
      let itemNo = seqIndex;
      let body = line;

      if (numMatch) {
        itemNo = Number(numMatch[1]);
        body = numMatch[2];
        seqIndex = itemNo + 1;
      } else {
        seqIndex++;
      }

      if (itemNo < 1 || itemNo > itemCount) {
        warnings.push(`Skipped out-of-range item #${itemNo}`);
        continue;
      }

      if (/\bbonus\b/i.test(body)) {
        parsedMap.set(itemNo, { answers: [], bonus: true });
        continue;
      }

      const tokens = body
        .split(/[\s,/|]+|\bor\b|\bo\b/i)
        .map((t) => normalizeToken(t))
        .filter((t): t is string => t !== null);

      if (tokens.length > 0) {
        parsedMap.set(itemNo, { answers: Array.from(new Set(tokens)), bonus: false });
      } else {
        warnings.push(`Item ${itemNo}: could not read "${body}"`);
      }
    }
  }

  const entries: AnswerKeyEntry[] = [];
  for (let i = 1; i <= itemCount; i++) {
    const prev = existing.find((e) => e.item === i) || {
      item: i,
      answers: [],
      points: 1,
      bonus: false,
    };
    const next = parsedMap.get(i);
    if (next) {
      entries.push({ ...prev, answers: next.answers, bonus: next.bonus });
    } else {
      entries.push(prev);
    }
  }

  return { entries, warnings, parsedCount: parsedMap.size };
}

/**
 * Parse pasted student roster lines ("Juan Dela Cruz" or "01, Juan Dela Cruz, 109283746512")
 */
export function parsePastedStudents(rawText: string, startNo = 1): Student[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, idx) => {
    const parts = line.split(/[\t,;]+/).map((p) => p.trim());
    let studentNo = String(startNo + idx).padStart(2, '0');
    let name = line;
    let lrnOrId: string | undefined;

    if (parts.length >= 2 && /^\d{1,2}$/.test(parts[0])) {
      studentNo = parts[0].padStart(2, '0');
      name = parts[1];
      lrnOrId = parts[2];
    } else if (parts.length >= 2) {
      name = parts[0];
      lrnOrId = parts[1];
    }

    return {
      id: createRecordId(),
      studentNo,
      name,
      lrnOrId,
    };
  });
}

export function downloadStudentTemplateExcel() {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Student No.', 'Full Name (Last, First)', 'LRN / Student ID'],
    ['01', 'Aquino, Bea', '109283746501'],
    ['02', 'Bautista, Carlo', '109283746502'],
    ['03', 'Cruz, Dana', '109283746503'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Students');
  XLSX.writeFile(wb, 'BantayAral_Students_Template.xlsx');
}

export function downloadAnswerKeyTemplateExcel(exam: Exam) {
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [['Item', 'Answer', 'Points', 'Bonus (YES/NO)']];
  for (const k of exam.keysBySet.A) {
    rows.push([k.item, k.answers.join('/'), k.points, k.bonus ? 'YES' : 'NO']);
  }
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Answer Key');
  XLSX.writeFile(wb, `${exam.title.replace(/[^a-z0-9]+/gi, '_')}_Key_Template.xlsx`);
}

export async function parseStudentsFromSpreadsheet(file: File): Promise<Student[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<(string | number)[]>(ws, { header: 1 });

  const students: Student[] = [];
  let seq = 1;
  for (const row of rows) {
    if (!row || row.length === 0) continue;
    const first = String(row[0] ?? '').trim();
    if (/^(no|student|#|name|pangalan|lrn)/i.test(first)) continue;

    let studentNo = String(seq).padStart(2, '0');
    let name = '';
    let lrn = '';

    if (/^\d{1,2}$/.test(first) && row[1]) {
      studentNo = first.padStart(2, '0');
      name = String(row[1]).trim();
      lrn = row[2] ? String(row[2]).trim() : '';
    } else {
      name = first;
      lrn = row[1] ? String(row[1]).trim() : '';
    }

    if (!name) continue;
    seq++;
    students.push({
      id: createRecordId(),
      studentNo,
      name,
      lrnOrId: lrn || undefined,
    });
  }
  return students;
}

export async function parseAnswerKeyFromSpreadsheet(
  file: File,
  itemCount: number,
  choiceMode: ChoiceMode,
  existing: AnswerKeyEntry[]
): Promise<AnswerKeyEntry[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<(string | number)[]>(ws, { header: 1 });

  const valid = getChoicesForMode(choiceMode);
  const map = new Map<number, AnswerKeyEntry>();

  for (const row of rows) {
    if (!row || row.length < 2) continue;
    const itemNo = Number(row[0]);
    if (!Number.isInteger(itemNo) || itemNo < 1 || itemNo > itemCount) continue;

    const rawAns = String(row[1] ?? '').toUpperCase();
    const answers = rawAns
      .split(/[\s,/|]+/)
      .map((t) => (t === 'TAMA' || t === 'TRUE' ? 'T' : t === 'MALI' || t === 'FALSE' ? 'F' : t))
      .filter((t) => valid.includes(t));

    const pts = Number(row[2]) > 0 ? Number(row[2]) : 1;
    const bonus = String(row[3] ?? '').toUpperCase() === 'YES' || /bonus/i.test(rawAns);

    map.set(itemNo, { item: itemNo, answers, points: pts, bonus });
  }

  return Array.from({ length: itemCount }, (_, idx) => {
    const i = idx + 1;
    return map.get(i) || existing.find((e) => e.item === i) || { item: i, answers: [], points: 1, bonus: false };
  });
}

export function exportExamToExcel(
  exam: Exam,
  cls: ClassGroup | undefined,
  papers: ScannedPaper[]
) {
  const wb = XLSX.utils.book_new();
  const analysis = computeItemAnalysis(exam, papers);
  const mastery = getDepEdMasteryLevel(analysis.mps);

  // 1. Summary
  const summaryRows = [
    ['BantayAral Exam Report Summary'],
    ['Exam Title', exam.title],
    ['Class', cls?.name || ''],
    ['Subject', exam.subject],
    ['Date', exam.date],
    ['Items', exam.itemCount],
    ['Scanned Papers', papers.length],
    ['Mean Score', Number(analysis.mean.toFixed(2))],
    ['MPS (%)', Number(analysis.mps.toFixed(2))],
    ['Mastery Level', mastery.label],
    ['Standard Deviation', Number(analysis.stdDev.toFixed(2))],
    ['Highest Score', analysis.highest],
    ['Lowest Score', analysis.lowest],
    ['Passed (>= ' + exam.passingRate + '%)', `${analysis.passedCount} / ${papers.length}`],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Summary');

  // 2. Scores
  const scoreRows: (string | number)[][] = [
    ['Student No.', 'Name', 'LRN / ID', 'Set', 'Score', 'Max Score', 'Percentage (%)', 'Status'],
  ];
  for (const p of papers) {
    const st = cls?.students.find((s) => s.studentNo === p.studentNo);
    scoreRows.push([
      p.studentNo || '--',
      st?.name || 'Unmatched Paper',
      st?.lrnOrId || '',
      p.set,
      p.score,
      p.maxScore,
      Number(p.percentage.toFixed(2)),
      p.passed ? 'Passed' : 'Remediation',
    ]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(scoreRows), 'Scores');

  // 3. Answers matrix
  const ansHeader: (string | number)[] = ['Student No.', 'Name', 'Set'];
  for (let i = 1; i <= exam.itemCount; i++) ansHeader.push(`Q${i}`);
  const ansRows: (string | number)[][] = [ansHeader];
  for (const p of papers) {
    const st = cls?.students.find((s) => s.studentNo === p.studentNo);
    const row: (string | number)[] = [p.studentNo, st?.name || 'Unmatched', p.set];
    for (let i = 1; i <= exam.itemCount; i++) {
      const it = p.items.find((x) => x.item === i);
      const val = it ? (it.manualOverride ?? it.selected).join('/') : '';
      row.push(val || '-');
    }
    ansRows.push(row);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ansRows), 'Answers');

  // 4. Item Analysis
  const iaRows: (string | number)[][] = [
    ['Item', 'Correct', 'Total', '% Correct', 'Difficulty (p)', 'Difficulty Level', 'Discrimination (D)', 'Verdict'],
  ];
  for (const st of analysis.stats) {
    iaRows.push([
      st.item,
      st.correctCount,
      st.totalPapers,
      Number(st.pctCorrect.toFixed(1)),
      Number(st.difficultyP.toFixed(2)),
      st.difficultyLabel,
      Number(st.discriminationD.toFixed(2)),
      st.verdict.action,
    ]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(iaRows), 'Item Analysis');

  // 5. Competencies
  if (exam.competencies.length > 0) {
    const compRows: (string | number)[][] = [
      ['Code', 'Competency', 'Items', 'Mean Mastery (%)', 'Students Needing Remediation'],
    ];
    for (const c of exam.competencies) {
      const compStats = analysis.stats.filter((s) => c.items.includes(s.item));
      const meanPct =
        compStats.length > 0
          ? compStats.reduce((a, b) => a + b.pctCorrect, 0) / compStats.length
          : 0;
      const remStudents = papers
        .filter((p) => {
          const correct = c.items.filter((itemNo) => {
            const keyEntry = (exam.keysBySet[p.set] || exam.keysBySet.A).find((k) => k.item === itemNo);
            if (keyEntry?.bonus) return true;
            const res = p.items.find((it) => it.item === itemNo);
            const ch = res ? res.manualOverride ?? res.selected : [];
            return ch.length === 1 && keyEntry?.answers.includes(ch[0]);
          }).length;
          return c.items.length > 0 && (correct / c.items.length) * 100 < exam.passingRate;
        })
        .map((p) => cls?.students.find((s) => s.studentNo === p.studentNo)?.name || `#${p.studentNo}`);
      compRows.push([
        c.code,
        c.description,
        c.items.join(', '),
        Number(meanPct.toFixed(1)),
        remStudents.join('; '),
      ]);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(compRows), 'Competencies');
  }

  // 6. Type of Test
  if (analysis.testTypeBreakdown.length > 0) {
    const ttRows: (string | number)[][] = [['Type of Test', 'Items', 'Mean MPS (%)']];
    for (const t of analysis.testTypeBreakdown) {
      ttRows.push([t.label, t.count, Number(t.meanPct.toFixed(1))]);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ttRows), 'Type of Test');
  }

  XLSX.writeFile(wb, `${exam.title.replace(/[^a-z0-9]+/gi, '_')}_Report.xlsx`);
}

export function exportClassRecordToExcel(
  cls: ClassGroup,
  subject: string,
  exams: Exam[],
  papers: ScannedPaper[],
  activities: ManualActivity[],
  config: SubjectGradeConfig
) {
  const wb = XLSX.utils.book_new();
  const terms: TermKey[] = ['T1', 'T2', 'T3'];
  const termResults: Record<TermKey, ReturnType<typeof computeTermGrades>> = {
    T1: computeTermGrades(
      cls.students,
      exams.filter((e) => e.term === 'T1'),
      papers,
      activities.filter((a) => a.term === 'T1'),
      config
    ),
    T2: computeTermGrades(
      cls.students,
      exams.filter((e) => e.term === 'T2'),
      papers,
      activities.filter((a) => a.term === 'T2'),
      config
    ),
    T3: computeTermGrades(
      cls.students,
      exams.filter((e) => e.term === 'T3'),
      papers,
      activities.filter((a) => a.term === 'T3'),
      config
    ),
  };

  for (const t of terms) {
    const rows: (string | number)[][] = [
      [`Class Record - ${cls.name} (${subject}) - ${t}`],
      [`Weights: WW ${config.wwWeight}% | PT ${config.ptWeight}% | EX ${config.exWeight}%`],
      ['No.', 'Student Name', 'WW PS', 'WW WS', 'PT PS', 'PT WS', 'Exam PS', 'Exam WS', 'Initial Grade', 'Term Grade', 'Descriptor'],
    ];
    for (const g of termResults[t]) {
      rows.push([
        g.studentNo,
        g.name,
        Number(g.wwPS.toFixed(2)),
        Number(g.wwWS.toFixed(2)),
        Number(g.ptPS.toFixed(2)),
        Number(g.ptWS.toFixed(2)),
        Number(g.exPS.toFixed(2)),
        Number(g.exWS.toFixed(2)),
        Number(g.initialGrade.toFixed(2)),
        g.termGrade,
        g.descriptor,
      ]);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), t);
  }

  // Final Grade summary sheet
  const finalRows: (string | number)[][] = [
    ['No.', 'Student Name', 'Term 1', 'Term 2', 'Term 3', 'Final Grade', 'Remarks'],
  ];
  cls.students.forEach((st, idx) => {
    const g1 = termResults.T1[idx]?.termGrade || 0;
    const g2 = termResults.T2[idx]?.termGrade || 0;
    const g3 = termResults.T3[idx]?.termGrade || 0;
    const active = [g1, g2, g3].filter((g) => g > 0);
    const avg = active.length > 0 ? Math.round(active.reduce((a, b) => a + b, 0) / active.length) : 0;
    const finalTransmuted = avg > 0 ? avg : transmuteGrade(0, config.transmutation);
    finalRows.push([
      st.studentNo,
      st.name,
      g1 || '-',
      g2 || '-',
      g3 || '-',
      finalTransmuted || '-',
      finalTransmuted >= 75 ? 'Passed' : finalTransmuted > 0 ? 'Needs Intervention' : 'Pending',
    ]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(finalRows), 'Final Grade');

  XLSX.writeFile(wb, `${cls.name.replace(/[^a-z0-9]+/gi, '_')}_${subject.replace(/[^a-z0-9]+/gi, '_')}_ClassRecord.xlsx`);
}
