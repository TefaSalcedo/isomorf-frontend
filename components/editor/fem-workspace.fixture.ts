import type { AnalysisCombination, AnalysisRun, AnalyticalModel } from '@/types/analysis';

export const combinations: AnalysisCombination[] = [
  { id: 'U1', name: 'Dead load', factors: { D: 1.4 } },
  { id: 'U2', name: 'Gravity strength', factors: { D: 1.2, L: 1.6 } },
  { id: 'S1', name: 'Gravity service', factors: { D: 1, L: 1 } },
];

export const model: AnalyticalModel = {
  nodes: [
    { id: 'N1', x_m: 0, y_m: 0, support: 'fixed' },
    { id: 'N2', x_m: 0, y_m: 3.3 },
    { id: 'N3', x_m: 6, y_m: 3.3 },
    { id: 'N4', x_m: 6, y_m: 0, support: 'fixed' },
  ],
  members: [
    { id: 'M1', element_id: 'C-01', start_node_id: 'N1', end_node_id: 'N2' },
    { id: 'M2', element_id: 'B-01', start_node_id: 'N2', end_node_id: 'N3' },
    { id: 'M3', element_id: 'C-02', start_node_id: 'N4', end_node_id: 'N3' },
  ],
};

export const currentRun: AnalysisRun = {
  id: 'run-12',
  document_revision: 12,
  design_code: 'NSR-10',
  status: 'completed',
  summary: { overall_pass: false, max_dcr: 1.14, governing_combination: 'U2', failing_members: ['B-01'] },
  analytical_model: model,
  created_at: '2026-12-30T16:32:00Z',
  results: {
    combinations: {
      U2: {
        nodal_displacements: [
          { node_id: 'N1', ux_m: 0, uy_m: 0, rz_rad: 0 },
          { node_id: 'N2', ux_m: 0.00041, uy_m: -0.00012, rz_rad: -0.0012 },
          { node_id: 'N3', ux_m: -0.00041, uy_m: -0.00012, rz_rad: 0.0012 },
          { node_id: 'N4', ux_m: 0, uy_m: 0, rz_rad: 0 },
        ],
        reactions: [
          { node_id: 'N1', Rx_kN: 13.2, Ry_kN: 87.6, Mz_kNm: 24.44 },
          { node_id: 'N4', Rx_kN: -13.2, Ry_kN: 87.6, Mz_kNm: -24.44 },
        ],
        member_forces: [{
          element_id: 'B-01',
          stations: [
            { x_m: 0, N: -13.2, V: 87.6, M: -68, deflection_m: -0.00012 },
            { x_m: 1.5, N: -13.2, V: 43.8, M: 30.55, deflection_m: -0.0042 },
            { x_m: 3, N: -13.2, V: 0, M: 63.4, deflection_m: -0.0068 },
            { x_m: 4.5, N: -13.2, V: -43.8, M: 30.55, deflection_m: -0.0042 },
            { x_m: 6, N: -13.2, V: -87.6, M: -68, deflection_m: -0.00012 },
          ],
          interior_maxima: { M: { x_m: 3, value: 63.4 } },
          deflection: { x_m: 3, value: -0.0068 },
        }],
      },
      S1: {
        nodal_displacements: [{ node_id: 'N2', ux_m: 0.00028, uy_m: -0.00008, rz_rad: -0.00082 }],
      },
    },
    checks: {
      'B-01': [
        { name: 'Flexure', clause: 'C.10', combination_id: 'U2', dcr: 1.14, pass: false },
        { name: 'Shear', clause: 'C.11', combination_id: 'U2', dcr: 0.61, pass: true },
        { name: 'Service deflection', clause: 'C.9.5', combination_id: 'S1', dcr: 0.46, pass: true },
      ],
      'C-01': [{ name: 'Axial–flexural interaction', clause: 'C.10', combination_id: 'U2', dcr: 0.73, pass: true }],
      'C-02': [{ name: 'Axial–flexural interaction', clause: 'C.10', combination_id: 'U2', dcr: 0.73, pass: true }],
    },
  },
};

export const previousRun: AnalysisRun = {
  id: 'run-11',
  document_revision: 11,
  design_code: 'ACI-318',
  status: 'completed',
  created_at: '2026-12-29T19:18:00Z',
  summary: { overall_pass: true, max_dcr: 0.92, governing_combination: 'U2', failing_members: [] },
  results: {
    checks: {
      'B-01': [{ name: 'Flexure', clause: '22.3', combination_id: 'U2', dcr: 0.92, pass: true }],
    },
  },
};
