import React from 'react';
import { Exam, Student } from '../types';
import { computeSheetLayout, FIDUCIAL_CENTERS, SHEET_H, SHEET_W } from '../lib/sheetGeometry';

interface AnswerSheetSvgProps {
  exam: Exam;
  schoolName?: string;
  student?: Student;
  className?: string;
}

export const AnswerSheetSvg: React.FC<AnswerSheetSvgProps> = ({
  exam,
  schoolName,
  student,
  className = '',
}) => {
  const layout = computeSheetLayout(exam.itemCount, exam.sheet);
  const stNo = student?.studentNo ? student.studentNo.padStart(2, '0') : '';

  const renderFiducial = (cx: number, cy: number, key: string) => (
    <g key={key}>
      <rect x={cx - 24} y={cy - 24} width={48} height={48} fill="#000" />
      <rect x={cx - 16} y={cy - 16} width={32} height={32} fill="#fff" />
      <rect x={cx - 8} y={cy - 8} width={16} height={16} fill="#000" />
    </g>
  );

  return (
    <svg
      viewBox={`0 0 ${SHEET_W} ${SHEET_H}`}
      className={`bg-white select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width={SHEET_W} height={SHEET_H} fill="#FFFFFF" />

      {/* 4 Concentric Fiducial Corner Markers */}
      {renderFiducial(FIDUCIAL_CENTERS.tl.x, FIDUCIAL_CENTERS.tl.y, 'tl')}
      {renderFiducial(FIDUCIAL_CENTERS.tr.x, FIDUCIAL_CENTERS.tr.y, 'tr')}
      {renderFiducial(FIDUCIAL_CENTERS.bl.x, FIDUCIAL_CENTERS.bl.y, 'bl')}
      {renderFiducial(FIDUCIAL_CENTERS.br.x, FIDUCIAL_CENTERS.br.y, 'br')}

      {/* Side Timing Squares */}
      {[260, 380, 500, 620, 740, 860, 980].map((y) => (
        <React.Fragment key={y}>
          <rect x={48} y={y} width={16} height={16} fill="#000" />
          <rect x={SHEET_W - 64} y={y} width={16} height={16} fill="#000" />
        </React.Fragment>
      ))}

      {/* Header */}
      <text x={100} y={88} fontSize={24} fontWeight="800" fill="#111827">
        BantayAral
      </text>
      <text x={700} y={88} fontSize={14} fontWeight="700" textAnchor="end" fill="#111827">
        {layout.presetLabel}
      </text>

      {exam.sheet.showHeaderInfo && (
        <text x={100} y={110} fontSize={12} fontWeight="600" fill="#374151">
          {[schoolName, exam.subject, exam.title].filter(Boolean).join(' · ')}
        </text>
      )}

      {/* Name / Score / Section / Date Lines */}
      <text x={100} y={142} fontSize={12} fill="#6B7280">
        Name
      </text>
      <line x1={142} y1={144} x2={495} y2={144} stroke="#9CA3AF" strokeWidth={1} />
      {student && (
        <text x={148} y={140} fontSize={13} fontWeight="600" fill="#111827">
          {student.name}
          {student.lrnOrId ? ` (${student.lrnOrId})` : ''}
        </text>
      )}

      <text x={525} y={142} fontSize={12} fill="#6B7280">
        Score
      </text>
      <line x1={568} y1={144} x2={700} y2={144} stroke="#9CA3AF" strokeWidth={1} />

      <text x={100} y={172} fontSize={12} fill="#6B7280">
        Subject
      </text>
      <line x1={150} y1={174} x2={375} y2={174} stroke="#9CA3AF" strokeWidth={1} />
      <text x={156} y={170} fontSize={12} fill="#111827">
        {exam.subject}
      </text>

      <text x={395} y={172} fontSize={12} fill="#6B7280">
        Date
      </text>
      <line x1={430} y1={174} x2={580} y2={174} stroke="#9CA3AF" strokeWidth={1} />
      <text x={436} y={170} fontSize={12} fill="#111827">
        {exam.date}
      </text>

      {/* Student No. Section */}
      <text x={100} y={220} fontSize={13} fontWeight="700" fill="#111827">
        Student No.
      </text>
      <text x={202} y={220} fontSize={10} fill="#6B7280">
        Tens
      </text>
      <text x={202} y={248} fontSize={10} fill="#6B7280">
        Ones
      </text>

      {layout.studentNoRows.tens.map((b) => {
        const filled = stNo !== '' && stNo[0] === b.label;
        return (
          <g key={`t_${b.label}`}>
            <circle
              cx={b.cx}
              cy={b.cy}
              r={b.r}
              fill={filled ? '#111827' : '#FFFFFF'}
              stroke="#374151"
              strokeWidth={1.3}
            />
            {!filled && (
              <text
                x={b.cx}
                y={b.cy + 3.5}
                fontSize={10}
                textAnchor="middle"
                fill="#6B7280"
              >
                {b.label}
              </text>
            )}
          </g>
        );
      })}

      {layout.studentNoRows.ones.map((b) => {
        const filled = stNo !== '' && stNo[1] === b.label;
        return (
          <g key={`o_${b.label}`}>
            <circle
              cx={b.cx}
              cy={b.cy}
              r={b.r}
              fill={filled ? '#111827' : '#FFFFFF'}
              stroke="#374151"
              strokeWidth={1.3}
            />
            {!filled && (
              <text
                x={b.cx}
                y={b.cy + 3.5}
                fontSize={10}
                textAnchor="middle"
                fill="#6B7280"
              >
                {b.label}
              </text>
            )}
          </g>
        );
      })}

      {/* Set A-D */}
      <text x={544} y={220} fontSize={13} fontWeight="700" fill="#111827">
        Set
      </text>
      {layout.setBubbles.map((b) => (
        <g key={`set_${b.label}`}>
          <circle
            cx={b.cx}
            cy={b.cy}
            r={b.r}
            fill="#FFFFFF"
            stroke="#374151"
            strokeWidth={1.3}
          />
          <text x={b.cx} y={b.cy + 3.5} fontSize={10} textAnchor="middle" fill="#6B7280">
            {b.label}
          </text>
        </g>
      ))}
      <text x={544} y={248} fontSize={10} fill="#6B7280">
        Shade one bubble fully with pencil or pen.
      </text>

      {/* Divider */}
      <line x1={96} y1={268} x2={704} y2={268} stroke="#E5E7EB" strokeWidth={1} />

      {/* Question Bubbles */}
      {layout.items.map((row) => (
        <g key={row.item}>
          <text
            x={row.numX + 4}
            y={row.y + 4}
            fontSize={layout.columns >= 4 ? 10 : 12}
            fontWeight="700"
            textAnchor="end"
            fill="#111827"
          >
            {row.item}
          </text>
          {row.bubbles.map((b) => (
            <g key={`${row.item}_${b.label}`}>
              <circle
                cx={b.cx}
                cy={b.cy}
                r={b.r}
                fill="#FFFFFF"
                stroke="#374151"
                strokeWidth={1.3}
              />
              <text
                x={b.cx}
                y={b.cy + 3.5}
                fontSize={b.r >= 9.5 ? 10 : 8.5}
                textAnchor="middle"
                fill="#6B7280"
              >
                {b.label}
              </text>
            </g>
          ))}
        </g>
      ))}

      {/* Footer */}
      <text x={400} y={1070} fontSize={11} textAnchor="middle" fill="#6B7280">
        BantayAral OMR · {exam.itemCount} items · Actual size print recommended (100%)
      </text>
    </svg>
  );
};
