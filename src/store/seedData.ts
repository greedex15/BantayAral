import { AnswerKeyEntry, AppState, Exam, ScannedItemResult, ScannedPaper } from '../types';
import { getDefaultSheetForItemCount } from '../lib/sheetGeometry';

const SAMPLE_KEY_PATTERN = [
  'A', 'C', 'B', 'D', 'A', 'B', 'C', 'D', 'A', 'B',
  'D', 'C', 'B', 'A', 'D', 'C', 'A', 'B', 'D', 'C',
  'B', 'A', 'C', 'D', 'B', 'A', 'D', 'C', 'D', 'C',
  'B', 'A', 'D', 'C', 'B', 'A', 'D', 'C', 'B', 'A',
];

function makeSampleKey(): AnswerKeyEntry[] {
  return SAMPLE_KEY_PATTERN.map((ans, idx) => ({
    item: idx + 1,
    answers: [ans],
    points: idx + 1 >= 36 ? 3 : 1, // 5 items x 3 pts + 35 items x 1 pt = 50 total points
    bonus: false,
  }));
}

function makeSamplePaper(
  exam: Exam,
  studentNo: string,
  accuracy: number,
  seedOffset: number,
  includeReviewItem = false
): ScannedPaper {
  const key = exam.keysBySet.A;
  const choices = ['A', 'B', 'C', 'D'];
  const items: ScannedItemResult[] = [];
  let score = 0;
  let maxScore = 0;
  let needsReviewCount = 0;

  for (let i = 1; i <= exam.itemCount; i++) {
    const k = key[i - 1];
    maxScore += k.points;
    const roll = ((i * 29 + seedOffset * 13) % 100) / 100;
    const correct = roll < accuracy;

    if (includeReviewItem && i === 12) {
      items.push({
        item: i,
        selected: ['A', 'C'],
        status: 'review',
      });
      needsReviewCount++;
      continue;
    }

    const ans = correct
      ? k.answers[0]
      : choices[(choices.indexOf(k.answers[0]) + 1) % choices.length];

    if (ans === k.answers[0]) score += k.points;
    items.push({
      item: i,
      selected: [ans],
      status: 'ok',
    });
  }

  const percentage = (score / maxScore) * 100;
  return {
    id: `paper_seed_${studentNo}`,
    examId: exam.id,
    studentNo,
    set: 'A',
    scannedAt: '2026-12-04T09:15:00.000Z',
    items,
    score,
    maxScore,
    percentage,
    passed: percentage >= exam.passingRate,
    needsReviewCount,
  };
}

export function createSeedState(): AppState {
  const classId = 'cls_narra_6';
  const examId = 'exam_sci_q2_sum1';

  const keyA = makeSampleKey();

  const sampleExam: Exam = {
    id: examId,
    title: 'Science Q2 Summative 1',
    classId,
    subject: 'Science 6',
    date: '2026-12-04',
    term: 'T1',
    component: 'ST1',
    itemCount: 40,
    testType: {
      enabled: true,
      mc: 25,
      tf: 10,
      matching: 5,
    },
    sheet: {
      ...getDefaultSheetForItemCount(40),
      preset: 'form40',
    },
    passingRate: 75,
    activeSetCount: 1,
    keysBySet: {
      A: keyA,
      B: keyA.map((k) => ({ ...k })),
      C: keyA.map((k) => ({ ...k })),
      D: keyA.map((k) => ({ ...k })),
    },
    competencies: [
      {
        id: 'comp_1',
        code: 'S6LT-IIa-1',
        description: 'Parts of a plant and their functions',
        items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      },
      {
        id: 'comp_2',
        code: 'S6LT-IIb-2',
        description: 'Photosynthesis and energy flow',
        items: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25],
      },
      {
        id: 'comp_3',
        code: 'S6LT-IIc-3',
        description: 'Food chains and food webs',
        items: Array.from({ length: 15 }, (_, idx) => idx + 26),
      },
    ],
    preparedBy: 'Ma. Elena Santos, Teacher III',
    notedBy: 'Roberto Villanueva, Principal II',
  };

  const papers: ScannedPaper[] = [
    makeSamplePaper(sampleExam, '01', 0.94, 1),
    makeSamplePaper(sampleExam, '02', 0.54, 2, true),
    makeSamplePaper(sampleExam, '03', 0.80, 3),
    makeSamplePaper(sampleExam, '04', 0.48, 4),
    makeSamplePaper(sampleExam, '05', 0.76, 5),
  ];

  return {
    classes: [
      {
        id: classId,
        name: 'Grade 6 - Narra',
        schoolName: 'San Isidro Elementary School',
        subjects: ['Science 6', 'Math 6'],
        students: [
          { id: 'st_01', studentNo: '01', name: 'Aquino, Bea', lrnOrId: '109283746501' },
          { id: 'st_02', studentNo: '02', name: 'Bautista, Carlo', lrnOrId: '109283746502' },
          { id: 'st_03', studentNo: '03', name: 'Cruz, Dana', lrnOrId: '109283746503' },
          { id: 'st_04', studentNo: '04', name: 'Dizon, Enzo', lrnOrId: '109283746504' },
          { id: 'st_05', studentNo: '05', name: 'Flores, Gia', lrnOrId: '109283746505' },
          { id: 'st_06', studentNo: '06', name: 'Garcia, Lance', lrnOrId: '109283746506' },
          { id: 'st_07', studentNo: '07', name: 'Mendoza, Rica', lrnOrId: '109283746507' },
          { id: 'st_08', studentNo: '08', name: 'Reyes, Miguel', lrnOrId: '109283746508' },
        ],
      },
    ],
    exams: [sampleExam],
    papers,
    activities: [
      {
        id: 'act_ww_1',
        classId,
        subject: 'Science 6',
        term: 'T1',
        component: 'WW',
        title: 'Seatwork #1: Plant Cells',
        date: '2026-12-02',
        hps: 20,
        scores: {
          st_01: 19,
          st_02: 14,
          st_03: 17,
          st_04: 11,
          st_05: 16,
          st_06: 18,
          st_07: 15,
          st_08: 13,
        },
      },
      {
        id: 'act_pt_1',
        classId,
        subject: 'Science 6',
        term: 'T1',
        component: 'PT',
        title: 'Performance Task 1: Ecosystem Diorama',
        date: '2026-12-08',
        hps: 50,
        scores: {
          st_01: 48,
          st_02: 36,
          st_03: 43,
          st_04: 34,
          st_05: 40,
          st_06: 44,
          st_07: 41,
          st_08: 38,
        },
      },
    ],
    subjectConfigs: {
      [`${classId}::Science 6`]: {
        wwWeight: 20,
        ptWeight: 50,
        exWeight: 30,
        st1Split: 30,
        st2Split: 30,
        teSplit: 40,
        transmutation: 'do015_adjusted',
      },
    },
    settings: {
      schoolName: 'San Isidro Elementary School',
      teacherName: 'Ma. Elena Santos',
      schoolHeadName: 'Roberto Villanueva',
      language: 'fil',
      pinEnabled: false,
      pinHash: '',
      recoveryCode: 'CHK-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
      storageMode: 'local',
      storageSetupComplete: false,
      schoolServerUrl: '',
      googleClientId: '',
      lastSyncedAt: '',
    },
  };
}
