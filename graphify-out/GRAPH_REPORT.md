# Graph Report - BantayAral  (2026-12-11)

## Corpus Check
- 24 files · ~140,966 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 1, .css 1, .tsbuildinfo 1)

## Summary
- 217 nodes · 533 edges · 11 communities
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `12853975`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Exam
- omrEngine.ts
- package.json
- App.tsx
- BantayAral
- compilerOptions
- types.ts
- seedData.ts
- vercel.json
- SchoolPortalView.tsx
- deped.ts

## God Nodes (most connected - your core abstractions)
1. `Exam` - 26 edges
2. `ScannedPaper` - 20 edges
3. `BantayAralAppShell()` - 19 edges
4. `ClassGroup` - 18 edges
5. `compilerOptions` - 15 edges
6. `react` - 13 edges
7. `getChoicesForMode()` - 13 edges
8. `computeItemAnalysis()` - 12 edges
9. `BantayAral` - 12 edges
10. `lucide-react` - 10 edges

## Surprising Connections (you probably didn't know these)
- `AnswerKeyEditorProps` --references--> `Exam`  [EXTRACTED]
  src/components/AnswerKeyEditor.tsx → src/types.ts
- `BantayAralAppShell()` --calls--> `AnswerKeyEditor()`  [EXTRACTED]
  src/App.tsx → src/components/AnswerKeyEditor.tsx
- `BantayAralAppShell()` --calls--> `ClassesManager()`  [EXTRACTED]
  src/App.tsx → src/components/ClassesAndSettings.tsx
- `BantayAralAppShell()` --calls--> `ClassRecordView()`  [EXTRACTED]
  src/App.tsx → src/components/ClassRecordView.tsx
- `BantayAralAppShell()` --calls--> `SchoolPortalView()`  [EXTRACTED]
  src/App.tsx → src/components/SchoolPortalView.tsx

## Import Cycles
- None detected.

## Communities (11 total, 0 thin omitted)

### Community 0 - "Exam"
Cohesion: 0.24
Nodes (20): lucide-react, react, ClassRecordViewProps, ItemAnalysisViewProps, ReportsViewProps, ResultsAndPaperViewProps, ScannerViewProps, SchoolPortalViewProps (+12 more)

### Community 1 - "omrEngine.ts"
Cohesion: 0.16
Nodes (22): AnswerSheetSvg(), CornerQuad, detectSheetCorners(), findCornerFiducial(), OmrScanOutput, renderSyntheticFilledSheet(), sampleBubbleFill(), scanSheetImage() (+14 more)

### Community 2 - "package.json"
Cohesion: 0.07
Nodes (29): dependencies, lucide-react, react, react-dom, xlsx, devDependencies, tailwindcss, @tailwindcss/vite (+21 more)

### Community 3 - "App.tsx"
Cohesion: 0.18
Nodes (19): react-dom, App(), BantayAralAppShell(), MainRoute, ExamFormModal(), PinLockScreen(), PrintSheetsView(), SettingsModal() (+11 more)

### Community 4 - "BantayAral"
Cohesion: 0.10
Nodes (19): Ang answer sheet, 🔑 Answer key, 🖨️ Answer sheets, 🆕 Bago sa version 1.3, Bakit BantayAral?, BantayAral, 📒 Class record (1.3), 👩‍🏫 Classes at iba pa (+11 more)

### Community 5 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+8 more)

### Community 6 - "types.ts"
Cohesion: 0.17
Nodes (21): AnswerKeyEditor(), AnswerKeyEditorProps, AnswerSheetSvgProps, ClassesManager(), getChoicesForMode(), downloadAnswerKeyTemplateExcel(), downloadStudentTemplateExcel(), parseAnswerKeyFromSpreadsheet() (+13 more)

### Community 7 - "seedData.ts"
Cohesion: 0.39
Nodes (7): getDefaultSheetForItemCount(), createSeedState(), makeSampleKey(), makeSamplePaper(), SAMPLE_KEY_PATTERN, AppProvider(), loadInitialState()

### Community 8 - "vercel.json"
Cohesion: 0.33
Nodes (5): buildCommand, framework, outputDirectory, rewrites, $schema

### Community 9 - "SchoolPortalView.tsx"
Cohesion: 0.14
Nodes (18): ATTENDANCE_STATUSES, AttendanceRecord, AttendanceStatus, AuditEntry, DemoAccount, LEGACY_STORAGE_KEY, loadDemoState(), localDateOffset() (+10 more)

### Community 10 - "deped.ts"
Cohesion: 0.23
Nodes (15): ClassRecordView(), computeTermGrades(), DEFAULT_SUBJECT_CONFIG, getDifficultyLabel(), getDiscriminationVerdict(), getGradeDescriptor(), ItemAnalysisStat, StudentTermGrade (+7 more)

## Knowledge Gaps
- **80 isolated node(s):** `name`, `private`, `version`, `type`, `dev` (+75 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 83 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Exam` to `omrEngine.ts`, `package.json`, `App.tsx`, `types.ts`, `SchoolPortalView.tsx`, `deped.ts`?**
  _High betweenness centrality (0.111) - this node is a cross-community bridge._
- **Why does `lucide-react` connect `Exam` to `package.json`, `App.tsx`, `types.ts`, `SchoolPortalView.tsx`, `deped.ts`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **What connects `name`, `private`, `version` to the rest of the system?**
  _80 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06881720430107527 - nodes in this community are weakly interconnected._
- **Should `BantayAral` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._
- **Should `SchoolPortalView.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.1368421052631579 - nodes in this community are weakly interconnected._