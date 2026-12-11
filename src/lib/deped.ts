import {
  ChoiceMode,
  Exam,
  GradeComponent,
  ManualActivity,
  ScannedPaper,
  SubjectGradeConfig,
  TransmutationMode,
} from '../types';

export function getChoicesForMode(mode: ChoiceMode): string[] {
  switch (mode) {
    case 'TF':
      return ['T', 'F'];
    case 'AC':
      return ['A', 'B', 'C'];
    case 'AD':
      return ['A', 'B', 'C', 'D'];
    case 'AE':
      return ['A', 'B', 'C', 'D', 'E'];
    case 'AF':
      return ['A', 'B', 'C', 'D', 'E', 'F'];
  }
}

export function getDepEdMasteryLevel(mps: number): {
  label: string;
  color: string;
} {
  if (mps >= 96) return { label: 'Mastered', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
  if (mps >= 86)
    return { label: 'Closely Approximating Mastery', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
  if (mps >= 66)
    return { label: 'Moving Towards Mastery', color: 'text-teal-700 bg-teal-50 border-teal-200' };
  if (mps >= 35) return { label: 'Average', color: 'text-amber-700 bg-amber-50 border-amber-200' };
  if (mps >= 15) return { label: 'Low', color: 'text-orange-700 bg-orange-50 border-orange-200' };
  if (mps >= 5) return { label: 'Very Low', color: 'text-rose-700 bg-rose-50 border-rose-200' };
  return { label: 'Absolutely No Mastery', color: 'text-rose-800 bg-rose-100 border-rose-300' };
}

export function getDifficultyLabel(p: number): string {
  if (p >= 0.81) return 'Very Easy';
  if (p >= 0.61) return 'Easy';
  if (p >= 0.41) return 'Moderate';
  if (p >= 0.21) return 'Difficult';
  return 'Very Difficult';
}

export function getDiscriminationVerdict(d: number): {
  quality: string;
  action: 'Retain' | 'Revise' | 'Reject';
  badgeClass: string;
} {
  if (d >= 0.4) {
    return { quality: 'Very Good', action: 'Retain', badgeClass: 'bg-emerald-100 text-emerald-800' };
  }
  if (d >= 0.3) {
    return { quality: 'Good', action: 'Retain', badgeClass: 'bg-emerald-50 text-emerald-700' };
  }
  if (d >= 0.2) {
    return { quality: 'Marginal', action: 'Revise', badgeClass: 'bg-amber-100 text-amber-800' };
  }
  return { quality: 'Poor', action: 'Reject', badgeClass: 'bg-rose-100 text-rose-700' };
}

/**
 * Standard DepEd DO 8, s. 2015 Transmutation Table (60% -> 75)
 */
export function transmuteDO8(initial: number): number {
  const s = Math.max(0, Math.min(100, initial));
  if (s === 100) return 100;
  if (s < 60) {
    // 0..59.99 maps in 4-point brackets from 60..74
    const bracket = Math.floor(s / 4);
    return Math.min(74, 60 + bracket);
  }
  // 60..99.99 maps in ~1.6-point brackets from 75..99
  const steps: [number, number][] = [
    [98.4, 99],
    [96.8, 98],
    [95.2, 97],
    [93.6, 96],
    [92.0, 95],
    [90.4, 94],
    [88.8, 93],
    [87.2, 92],
    [85.6, 91],
    [84.0, 90],
    [82.4, 89],
    [80.8, 88],
    [79.2, 87],
    [77.6, 86],
    [76.0, 85],
    [74.4, 84],
    [72.8, 83],
    [71.2, 82],
    [69.6, 81],
    [68.0, 80],
    [66.4, 79],
    [64.8, 78],
    [63.2, 77],
    [61.6, 76],
    [60.0, 75],
  ];
  for (const [min, grade] of steps) {
    if (s >= min) return grade;
  }
  return 75;
}

/**
 * DepEd DO 015, s. 2026 Adjusted Transmutation Table (SY 2026-2027: 70 = 75)
 */
export function transmuteDO015Adjusted(initial: number): number {
  const s = Math.max(0, Math.min(100, initial));
  if (s >= 100) return 100;
  if (s >= 70) {
    // 70..99.99 -> 75..99 (step = 30 / 25 = 1.2)
    return Math.min(99, 75 + Math.floor((s - 70) / 1.2));
  }
  // 0..69.99 -> 60..74 (15 brackets across 70 points)
  return Math.min(74, 60 + Math.floor((s / 70) * 15));
}

export function transmuteGrade(initial: number, mode: TransmutationMode): number {
  if (mode === 'none') return Math.round(initial);
  if (mode === 'do8_2015') return transmuteDO8(initial);
  return transmuteDO015Adjusted(initial);
}

export function getGradeDescriptor(grade: number, mode: TransmutationMode): {
  label: string;
  passing: boolean;
} {
  if (mode === 'do015_adjusted' || mode === 'none') {
    if (grade >= 90) return { label: 'Advancing', passing: true };
    if (grade >= 85) return { label: 'Proficient', passing: true };
    if (grade >= 80) return { label: 'Benchmarking', passing: true };
    if (grade >= 75) return { label: 'Approaching', passing: true };
    if (grade >= 70) return { label: 'Developing', passing: false };
    return { label: 'Emerging', passing: false };
  }
  if (grade >= 90) return { label: 'Outstanding', passing: true };
  if (grade >= 85) return { label: 'Very Satisfactory', passing: true };
  if (grade >= 80) return { label: 'Satisfactory', passing: true };
  if (grade >= 75) return { label: 'Fairly Satisfactory', passing: true };
  return { label: 'Did Not Meet Expectations', passing: false };
}

export const DEFAULT_SUBJECT_CONFIG: SubjectGradeConfig = {
  wwWeight: 20,
  ptWeight: 50,
  exWeight: 30,
  st1Split: 30,
  st2Split: 30,
  teSplit: 40,
  transmutation: 'do015_adjusted',
};

export const SUBJECT_WEIGHT_PRESETS: {
  id: string;
  label: string;
  ww: number;
  pt: number;
  ex: number;
}[] = [
  { id: 'core', label: 'Core / Most Subjects (20 / 50 / 30)', ww: 20, pt: 50, ex: 30 },
  { id: 'mapeh_tle', label: 'MAPEH / EPP / TLE (20 / 60 / 20)', ww: 20, pt: 60, ex: 20 },
  { id: 'shs_immersion', label: 'SHS Research / Immersion (25 / 45 / 30)', ww: 25, pt: 45, ex: 30 },
];

export interface StudentTermGrade {
  studentId: string;
  studentNo: string;
  name: string;
  wwScore: number;
  wwHps: number;
  wwPS: number;
  wwWS: number;
  ptScore: number;
  ptHps: number;
  ptPS: number;
  ptWS: number;
  st1PS: number;
  st2PS: number;
  tePS: number;
  exPS: number;
  exWS: number;
  initialGrade: number;
  termGrade: number;
  missingCount: number;
  descriptor: string;
  passing: boolean;
}

export function computeTermGrades(
  students: { id: string; studentNo: string; name: string }[],
  exams: Exam[],
  papers: ScannedPaper[],
  activities: ManualActivity[],
  config: SubjectGradeConfig
): StudentTermGrade[] {
  const byComponent = (comp: GradeComponent) => ({
    compExams: exams.filter((e) => e.component === comp),
    compActs: activities.filter((a) => a.component === comp),
  });

  const getComponentTotals = (comp: GradeComponent, studentId: string, studentNo: string) => {
    const { compExams, compActs } = byComponent(comp);
    let totalScore = 0;
    let totalHps = 0;
    let missing = 0;

    for (const exam of compExams) {
      const keyMax = exam.keysBySet.A.reduce((acc, k) => acc + k.points, 0) || exam.itemCount;
      totalHps += keyMax;
      const paper = papers.find((p) => p.examId === exam.id && p.studentNo === studentNo);
      if (paper) {
        totalScore += paper.score;
      } else {
        missing++;
      }
    }

    for (const act of compActs) {
      totalHps += act.hps;
      const val = act.scores[studentId];
      if (typeof val === 'number' && !Number.isNaN(val)) {
        totalScore += val;
      } else {
        missing++;
      }
    }

    const ps = totalHps > 0 ? (totalScore / totalHps) * 100 : 0;
    return { totalScore, totalHps, ps, missing };
  };

  return students.map((st) => {
    const ww = getComponentTotals('WW', st.id, st.studentNo);
    const pt = getComponentTotals('PT', st.id, st.studentNo);
    const st1 = getComponentTotals('ST1', st.id, st.studentNo);
    const st2 = getComponentTotals('ST2', st.id, st.studentNo);
    const te = getComponentTotals('TE', st.id, st.studentNo);

    // Weighted Exam PS across whichever exam subcomponents exist
    const activeExParts: { ps: number; weight: number }[] = [];
    if (st1.totalHps > 0) activeExParts.push({ ps: st1.ps, weight: config.st1Split });
    if (st2.totalHps > 0) activeExParts.push({ ps: st2.ps, weight: config.st2Split });
    if (te.totalHps > 0) activeExParts.push({ ps: te.ps, weight: config.teSplit });

    const exTotalSplit = activeExParts.reduce((s, p) => s + p.weight, 0);
    const exPS =
      exTotalSplit > 0
        ? activeExParts.reduce((s, p) => s + p.ps * (p.weight / exTotalSplit), 0)
        : 0;

    // Re-normalize weights if a main component has 0 HPS so grades remain meaningful
    const hasWW = ww.totalHps > 0;
    const hasPT = pt.totalHps > 0;
    const hasEX = exTotalSplit > 0;

    const wwWS = hasWW ? (ww.ps * config.wwWeight) / 100 : 0;
    const ptWS = hasPT ? (pt.ps * config.ptWeight) / 100 : 0;
    const exWS = hasEX ? (exPS * config.exWeight) / 100 : 0;

    const activeWeightSum =
      (hasWW ? config.wwWeight : 0) +
      (hasPT ? config.ptWeight : 0) +
      (hasEX ? config.exWeight : 0);

    const rawInitial = wwWS + ptWS + exWS;
    const initialGrade =
      activeWeightSum > 0 && activeWeightSum < 100
        ? (rawInitial / activeWeightSum) * 100
        : rawInitial;

    const termGrade = activeWeightSum > 0 ? transmuteGrade(initialGrade, config.transmutation) : 0;
    const desc = getGradeDescriptor(termGrade, config.transmutation);

    return {
      studentId: st.id,
      studentNo: st.studentNo,
      name: st.name,
      wwScore: ww.totalScore,
      wwHps: ww.totalHps,
      wwPS: ww.ps,
      wwWS,
      ptScore: pt.totalScore,
      ptHps: pt.totalHps,
      ptPS: pt.ps,
      ptWS,
      st1PS: st1.ps,
      st2PS: st2.ps,
      tePS: te.ps,
      exPS,
      exWS,
      initialGrade,
      termGrade,
      missingCount: ww.missing + pt.missing + st1.missing + st2.missing + te.missing,
      descriptor: activeWeightSum > 0 ? desc.label : 'No Data',
      passing: desc.passing,
    };
  });
}

export interface ItemAnalysisStat {
  item: number;
  correctCount: number;
  totalPapers: number;
  pctCorrect: number;
  difficultyP: number;
  difficultyLabel: string;
  discriminationD: number;
  verdict: ReturnType<typeof getDiscriminationVerdict>;
  choiceCounts: Record<string, number>;
  blankCount: number;
  multiCount: number;
  isBonus: boolean;
}

export function computeItemAnalysis(
  exam: Exam,
  papers: ScannedPaper[]
): {
  stats: ItemAnalysisStat[];
  leastMastered: ItemAnalysisStat[];
  upperLowerCount: number;
  mps: number;
  mean: number;
  stdDev: number;
  highest: number;
  lowest: number;
  passedCount: number;
  testTypeBreakdown: { label: string; count: number; meanPct: number }[];
} {
  const choices = getChoicesForMode(exam.sheet.choices);
  const totalPapers = papers.length;

  const maxScore = exam.keysBySet.A.reduce((s, k) => s + k.points, 0) || exam.itemCount;
  const scores = papers.map((p) => p.score);
  const mean = totalPapers > 0 ? scores.reduce((a, b) => a + b, 0) / totalPapers : 0;
  const mps = maxScore > 0 ? (mean / maxScore) * 100 : 0;
  const variance =
    totalPapers > 0
      ? scores.reduce((sum, sc) => sum + Math.pow(sc - mean, 2), 0) / totalPapers
      : 0;
  const stdDev = Math.sqrt(variance);
  const highest = totalPapers > 0 ? Math.max(...scores) : 0;
  const lowest = totalPapers > 0 ? Math.min(...scores) : 0;
  const passedCount = papers.filter((p) => p.passed).length;

  // Upper / lower 27%
  const sortedPapers = [...papers].sort((a, b) => b.score - a.score);
  const upperLowerCount = totalPapers >= 2 ? Math.max(1, Math.round(totalPapers * 0.27)) : 0;
  const upperSet = sortedPapers.slice(0, upperLowerCount);
  const lowerSet = sortedPapers.slice(Math.max(0, totalPapers - upperLowerCount));

  const isPaperItemCorrect = (paper: ScannedPaper, itemNo: number): boolean => {
    const keySet = exam.keysBySet[paper.set] || exam.keysBySet.A;
    const keyEntry = keySet.find((k) => k.item === itemNo);
    if (!keyEntry) return false;
    if (keyEntry.bonus) return true;
    const itemRes = paper.items.find((i) => i.item === itemNo);
    if (!itemRes) return false;
    const chosen = itemRes.manualOverride ?? itemRes.selected;
    if (chosen.length !== 1) return false;
    return keyEntry.answers.includes(chosen[0]);
  };

  const stats: ItemAnalysisStat[] = [];

  for (let i = 1; i <= exam.itemCount; i++) {
    const keyEntry = exam.keysBySet.A.find((k) => k.item === i);
    const choiceCounts: Record<string, number> = {};
    for (const c of choices) choiceCounts[c] = 0;

    let blankCount = 0;
    let multiCount = 0;
    let correctCount = 0;

    for (const p of papers) {
      const itemRes = p.items.find((it) => it.item === i);
      const chosen = itemRes ? itemRes.manualOverride ?? itemRes.selected : [];
      if (chosen.length === 0) {
        blankCount++;
      } else if (chosen.length > 1) {
        multiCount++;
      } else if (choiceCounts[chosen[0]] !== undefined) {
        choiceCounts[chosen[0]]++;
      }
      if (isPaperItemCorrect(p, i)) correctCount++;
    }

    const pVal = totalPapers > 0 ? correctCount / totalPapers : 0;
    let dVal = 0;
    if (upperLowerCount > 0) {
      const upperCorrect = upperSet.filter((p) => isPaperItemCorrect(p, i)).length;
      const lowerCorrect = lowerSet.filter((p) => isPaperItemCorrect(p, i)).length;
      dVal = (upperCorrect - lowerCorrect) / upperLowerCount;
    }

    stats.push({
      item: i,
      correctCount,
      totalPapers,
      pctCorrect: pVal * 100,
      difficultyP: pVal,
      difficultyLabel: getDifficultyLabel(pVal),
      discriminationD: dVal,
      verdict: getDiscriminationVerdict(dVal),
      choiceCounts,
      blankCount,
      multiCount,
      isBonus: keyEntry?.bonus ?? false,
    });
  }

  const leastMastered = [...stats]
    .sort((a, b) => a.pctCorrect - b.pctCorrect)
    .slice(0, Math.min(10, stats.length));

  const testTypeBreakdown: { label: string; count: number; meanPct: number }[] = [];
  if (exam.testType.enabled) {
    let cursor = 1;
    const groups = [
      { label: 'Multiple Choice', count: exam.testType.mc },
      { label: 'True or False', count: exam.testType.tf },
      { label: 'Matching', count: exam.testType.matching },
    ];
    for (const g of groups) {
      if (g.count > 0) {
        const slice = stats.slice(cursor - 1, cursor - 1 + g.count);
        const avg =
          slice.length > 0
            ? slice.reduce((s, it) => s + it.pctCorrect, 0) / slice.length
            : 0;
        testTypeBreakdown.push({ label: g.label, count: slice.length, meanPct: avg });
        cursor += g.count;
      }
    }
  }

  return {
    stats,
    leastMastered,
    upperLowerCount,
    mps,
    mean,
    stdDev,
    highest,
    lowest,
    passedCount,
    testTypeBreakdown,
  };
}
