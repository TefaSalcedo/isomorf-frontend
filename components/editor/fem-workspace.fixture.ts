import type { AnalysisCombination, AnalysisRun, AnalysisRunSummary, AnalyticalModel } from '@/types/analysis';

// Captured from the backend portal-frame case; only the combinations and stations needed by the tests are kept.
export const combinations: AnalysisCombination[] = [
  {"id":"U1","kind":"ultimate","factors":{"D":1.4},"reference":"NSR-10 B.2.4-1"},
  {"id":"U2","kind":"ultimate","factors":{"D":1.2,"L":1.6,"S":0.5},"reference":"NSR-10 B.2.4-2"},
  {"id":"S-L","kind":"service","factors":{"L":1},"reference":"NSR-10 Table C.9.5(b)"},
];

export const aciCombinations: AnalysisCombination[] = [
  {"id":"U1","kind":"ultimate","factors":{"D":1.4},"reference":"ASCE 7-22 §2.3.1 (1)"},
  {"id":"U2","kind":"ultimate","factors":{"D":1.2,"L":1.6,"S":0.3},"reference":"ASCE 7-22 §2.3.1 (2)"},
  {"id":"S-L","kind":"service","factors":{"L":1},"reference":"ACI 318-19 Table 24.2.2"},
];

export const model: AnalyticalModel = {
  project_id: "d058e7da-aacc-4f09-b36d-13172d5c13a9",
  document_revision: 1,
  coordinate_unit: "m",
  nodes: [
    {"id":"N1","x_m":0,"y_m":0,"support":"fixed"},
    {"id":"N2","x_m":0,"y_m":3.3,"support":"free"},
    {"id":"N3","x_m":6,"y_m":3.3,"support":"free"},
    {"id":"N4","x_m":6,"y_m":0,"support":"fixed"},
  ],
  members: [
    {"element_id":"4b940eb1-5b0d-44bd-a7e4-a2f0c25829d4","element_type":"column","start_node_id":"N1","end_node_id":"N2","length_m":3.3,"material_ref":"preset:concrete-28","section_ref":"preset:rect-30x50","shape":"rectangular","b_m":0.3,"h_m":0.5,"area_m2":0.15,"gross_inertia_m4":0.0031249999999999997,"inertia_m4":0.0031249999999999997,"fc_mpa":28,"ec_mpa":24870,"density_kg_m3":2400,"fy_mpa":420,"fyt_mpa":420,"effective_depth_mm":450,"reinforcement_layers":[{"depth_mm":55,"area_mm2":1400},{"depth_mm":445,"area_mm2":1400}]},
    {"element_id":"145e5b34-7a5c-46c1-80ff-bd55f5eaeb08","element_type":"beam","start_node_id":"N2","end_node_id":"N3","length_m":6,"material_ref":"preset:concrete-28","section_ref":"preset:rect-30x50","shape":"rectangular","b_m":0.3,"h_m":0.5,"area_m2":0.15,"gross_inertia_m4":0.0031249999999999997,"inertia_m4":0.0031249999999999997,"fc_mpa":28,"ec_mpa":24870,"density_kg_m3":2400,"fy_mpa":420,"fyt_mpa":420,"effective_depth_mm":450,"reinforcement_layers":[]},
    {"element_id":"26540c92-0757-4725-80a6-4110c2b765f8","element_type":"column","start_node_id":"N4","end_node_id":"N3","length_m":3.3,"material_ref":"preset:concrete-28","section_ref":"preset:rect-30x50","shape":"rectangular","b_m":0.3,"h_m":0.5,"area_m2":0.15,"gross_inertia_m4":0.0031249999999999997,"inertia_m4":0.0031249999999999997,"fc_mpa":28,"ec_mpa":24870,"density_kg_m3":2400,"fy_mpa":420,"fyt_mpa":420,"effective_depth_mm":450,"reinforcement_layers":[{"depth_mm":55,"area_mm2":1400},{"depth_mm":445,"area_mm2":1400}]},
  ],
  loads: [
    {"load_id":"e47038dc-3796-4dcf-8253-bf6a4c781a55","load_case_id":"bf392a7a-9993-4285-93dd-26a9ea3c270f","category":"L","kind":"distributed","element_id":"145e5b34-7a5c-46c1-80ff-bd55f5eaeb08","node_id":null,"x":0,"y":-65,"moment_knm":0,"position_m":null},
    {"load_id":null,"load_case_id":null,"category":"D","kind":"distributed","element_id":"4b940eb1-5b0d-44bd-a7e4-a2f0c25829d4","node_id":null,"x":0,"y":-3.530394,"moment_knm":0,"position_m":null},
    {"load_id":null,"load_case_id":null,"category":"D","kind":"distributed","element_id":"145e5b34-7a5c-46c1-80ff-bd55f5eaeb08","node_id":null,"x":0,"y":-3.530394,"moment_knm":0,"position_m":null},
    {"load_id":null,"load_case_id":null,"category":"D","kind":"distributed","element_id":"26540c92-0757-4725-80a6-4110c2b765f8","node_id":null,"x":0,"y":-3.530394,"moment_knm":0,"position_m":null},
  ],
  notes: [
    "2D centerline frame: x/y are the stored endpoints; only coincident endpoints are connected. This does not infer elevations, connect member crossings, or convert slab/wall loads into tributary loads.",
    "Section dimensions are stored in metres, independently of coordinate_unit.",
    "In the NSR-10 subset, S is the input slot for the governing applicable roof live, hail or ponding action (B.2.4.2), not an NSR snow provision.",
  ],
};

export const currentRun: AnalysisRun = {
  id: "05da7cef-a8f0-4895-b299-84c616104aa1",
  project_id: "d058e7da-aacc-4f09-b36d-13172d5c13a9",
  document_revision: 1,
  design_code: "NSR-10",
  status: "completed",
  summary: {"notes":["Results are linear-elastic 2D frame and sectional screening calculations, not a code compliance certification."],"passed":false,"node_count":4,"member_count":3,"governing_dcr":1.1782661247278468,"combination_count":4},
  created_at: "2026-12-30T17:52:06.610760Z",
  analytical_model: model,
  results: {
    combinations: [
      {
        reactions: {"N1":{"fx_kn":114.77462121805515,"fy_kn":338.68977864,"mz_knm":-124.93465196683428},"N4":{"fx_kn":-114.77462121805515,"fy_kn":338.68977864,"mz_knm":124.93465196683432}},
        combination: {"id":"U2","kind":"ultimate","factors":{"D":1.2,"L":1.6},"reference":"NSR-10 B.2.4-2"},
        displacements: {"N1":{"ux_m":0,"uy_m":0,"rz_rad":0},"N2":{"ux_m":0.00009229965518138854,"uy_m":-0.0002934214381761158,"rz_rad":-0.002736321171425905},"N3":{"ux_m":-0.00009229965518138612,"uy_m":-0.0002934214381761158,"rz_rad":0.0027363211714259037},"N4":{"ux_m":0,"uy_m":0,"rz_rad":0}},
        equilibrium_residual: {"fx_kn":0,"fy_kn":-2.1316282072803006e-14,"mz_knm":-7.105427357601002e-14},
        members: [
          {
            element_id: "4b940eb1-5b0d-44bd-a7e4-a2f0c25829d4",
            end_forces: {"M1":-124.93465196683428,"M2":-253.82159805274765,"N1":338.68977864,"N2":-324.7094184,"V1":-114.77462121805515,"V2":114.77462121805515},
            extrema: {
              max_axial: {"x_m":0,"side":"right","axial_kn":-338.68977864,"shear_kn":-114.77462121805515,"moment_knm":124.93465196683428,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              max_shear: {"x_m":0,"side":"right","axial_kn":-338.68977864,"shear_kn":-114.77462121805515,"moment_knm":124.93465196683428,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              max_moment: {"x_m":0,"side":"right","axial_kn":-338.68977864,"shear_kn":-114.77462121805515,"moment_knm":124.93465196683428,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              min_moment: {"x_m":3.3,"side":"left","axial_kn":-324.7094184,"shear_kn":-114.77462121805515,"moment_knm":-253.82159805274767,"transverse_deflection_mm":-0.09229965518139052,"chord_relative_deflection_mm":-1.9786689647860456e-15},
              max_tension: {"x_m":3.3,"side":"left","axial_kn":-324.7094184,"shear_kn":-114.77462121805515,"moment_knm":-253.82159805274767,"transverse_deflection_mm":-0.09229965518139052,"chord_relative_deflection_mm":-1.9786689647860456e-15},
              max_compression: {"x_m":0,"side":"right","axial_kn":-338.68977864,"shear_kn":-114.77462121805515,"moment_knm":124.93465196683428,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              max_transverse_deflection: {"x_m":2.17704315886134,"side":"interior","axial_kn":-329.46679451305783,"shear_kn":-114.77462121805515,"moment_knm":-124.93465196683425,"transverse_deflection_mm":1.2698134755867232,"chord_relative_deflection_mm":1.3307044855497239},
              max_chord_relative_deflection: {"x_m":2.1943054718640105,"side":"interior","axial_kn":-329.39366319355696,"shear_kn":-114.77462121805515,"moment_knm":-126.91592740306328,"transverse_deflection_mm":1.269572698703496,"chord_relative_deflection_mm":1.3309465285264304},
            },
            critical_stations: [
              {"x_m":0,"side":"right","axial_kn":-338.68977864,"shear_kn":-114.77462121805515,"moment_knm":124.93465196683428,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              {"x_m":2.17704315886134,"side":"interior","axial_kn":-329.46679451305783,"shear_kn":-114.77462121805515,"moment_knm":-124.93465196683425,"transverse_deflection_mm":1.2698134755867232,"chord_relative_deflection_mm":1.3307044855497239},
              {"x_m":2.1943054718640105,"side":"interior","axial_kn":-329.39366319355696,"shear_kn":-114.77462121805515,"moment_knm":-126.91592740306328,"transverse_deflection_mm":1.269572698703496,"chord_relative_deflection_mm":1.3309465285264304},
              {"x_m":3.3,"side":"left","axial_kn":-324.7094184,"shear_kn":-114.77462121805515,"moment_knm":-253.82159805274767,"transverse_deflection_mm":-0.09229965518139052,"chord_relative_deflection_mm":-1.9786689647860456e-15},
            ],
          },
          {
            element_id: "145e5b34-7a5c-46c1-80ff-bd55f5eaeb08",
            end_forces: {"M1":253.82159805274762,"M2":-253.82159805274773,"N1":114.77462121805515,"N2":-114.77462121805515,"V1":324.7094184,"V2":324.7094184},
            extrema: {
              max_axial: {"x_m":0,"side":"right","axial_kn":-114.77462121805515,"shear_kn":324.7094184,"moment_knm":-253.82159805274762,"transverse_deflection_mm":-0.2934214381761158,"chord_relative_deflection_mm":0},
              max_shear: {"x_m":0,"side":"right","axial_kn":-114.77462121805515,"shear_kn":324.7094184,"moment_knm":-253.82159805274762,"transverse_deflection_mm":-0.2934214381761158,"chord_relative_deflection_mm":0},
              max_moment: {"x_m":3,"side":"interior","axial_kn":-114.77462121805515,"shear_kn":0,"moment_knm":233.2425295472524,"transverse_deflection_mm":-9.098160156472993,"chord_relative_deflection_mm":-8.804738718296878},
              min_moment: {"x_m":0,"side":"right","axial_kn":-114.77462121805515,"shear_kn":324.7094184,"moment_knm":-253.82159805274762,"transverse_deflection_mm":-0.2934214381761158,"chord_relative_deflection_mm":0},
              max_tension: {"x_m":0,"side":"right","axial_kn":-114.77462121805515,"shear_kn":324.7094184,"moment_knm":-253.82159805274762,"transverse_deflection_mm":-0.2934214381761158,"chord_relative_deflection_mm":0},
              max_compression: {"x_m":0,"side":"right","axial_kn":-114.77462121805515,"shear_kn":324.7094184,"moment_knm":-253.82159805274762,"transverse_deflection_mm":-0.2934214381761158,"chord_relative_deflection_mm":0},
              max_transverse_deflection: {"x_m":3,"side":"interior","axial_kn":-114.77462121805515,"shear_kn":0,"moment_knm":233.2425295472524,"transverse_deflection_mm":-9.098160156472993,"chord_relative_deflection_mm":-8.804738718296878},
              max_chord_relative_deflection: {"x_m":3,"side":"interior","axial_kn":-114.77462121805515,"shear_kn":0,"moment_knm":233.2425295472524,"transverse_deflection_mm":-9.098160156472993,"chord_relative_deflection_mm":-8.804738718296878},
            },
            critical_stations: [
              {"x_m":0,"side":"right","axial_kn":-114.77462121805515,"shear_kn":324.7094184,"moment_knm":-253.82159805274762,"transverse_deflection_mm":-0.2934214381761158,"chord_relative_deflection_mm":0},
              {"x_m":2.999999999999999,"side":"interior","axial_kn":-114.77462121805515,"shear_kn":1.1368683772161603e-13,"moment_knm":233.24252954725233,"transverse_deflection_mm":-9.09816015647299,"chord_relative_deflection_mm":-8.804738718296875},
              {"x_m":3,"side":"interior","axial_kn":-114.77462121805515,"shear_kn":0,"moment_knm":233.2425295472524,"transverse_deflection_mm":-9.098160156472993,"chord_relative_deflection_mm":-8.804738718296878},
              {"x_m":6,"side":"left","axial_kn":-114.77462121805515,"shear_kn":-324.7094184,"moment_knm":-253.8215980527475,"transverse_deflection_mm":-0.293421438176112,"chord_relative_deflection_mm":3.7947076036992655e-15},
            ],
          },
        ],
      },
      {
        reactions: {"N1":{"fx_kn":68.92639963387259,"fy_kn":194.99999999999997,"mz_knm":-75.02787339393252},"N4":{"fx_kn":-68.92639963387268,"fy_kn":195.00000000000003,"mz_knm":75.0278733939327}},
        combination: {"id":"S-L","kind":"service","factors":{"L":1},"reference":"NSR-10 Table C.9.5(b)"},
        displacements: {"N1":{"ux_m":0,"uy_m":0,"rz_rad":0},"N2":{"ux_m":0.000055429352339264705,"uy_m":-0.00017249698431845596,"rz_rad":-0.0016432619388044567},"N3":{"ux_m":-0.000055429352339259765,"uy_m":-0.000172496984318456,"rz_rad":0.0016432619388044559},"N4":{"ux_m":0,"uy_m":0,"rz_rad":0}},
        equilibrium_residual: {"fx_kn":-8.526512829121202e-14,"fy_kn":0,"mz_knm":3.268496584496461e-13},
        members: [
          {
            element_id: "4b940eb1-5b0d-44bd-a7e4-a2f0c25829d4",
            end_forces: {"M1":-75.02787339393252,"M2":-152.429245397847,"N1":194.99999999999997,"N2":-194.99999999999997,"V1":-68.92639963387259,"V2":68.92639963387259},
            extrema: {
              max_axial: {"x_m":0,"side":"right","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":75.02787339393252,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              max_shear: {"x_m":0,"side":"right","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":75.02787339393252,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              max_moment: {"x_m":0,"side":"right","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":75.02787339393252,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              min_moment: {"x_m":3.3,"side":"left","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":-152.429245397847,"transverse_deflection_mm":-0.05542935233926637,"chord_relative_deflection_mm":-1.666960840196463e-15},
              max_tension: {"x_m":0,"side":"right","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":75.02787339393252,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              max_compression: {"x_m":0,"side":"right","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":75.02787339393252,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              max_transverse_deflection: {"x_m":2.177043158861339,"side":"interior","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":-75.0278733939325,"transverse_deflection_mm":0.7625698969851947,"chord_relative_deflection_mm":0.7991371976852889},
              max_chord_relative_deflection: {"x_m":2.194305471864009,"side":"interior","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":-76.21770247855953,"transverse_deflection_mm":0.7624253015729009,"chord_relative_deflection_mm":0.7992825534334849},
            },
            critical_stations: [
              {"x_m":0,"side":"right","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":75.02787339393252,"transverse_deflection_mm":0,"chord_relative_deflection_mm":0},
              {"x_m":2.177043158861339,"side":"interior","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":-75.0278733939325,"transverse_deflection_mm":0.7625698969851947,"chord_relative_deflection_mm":0.7991371976852889},
              {"x_m":2.194305471864009,"side":"interior","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":-76.21770247855953,"transverse_deflection_mm":0.7624253015729009,"chord_relative_deflection_mm":0.7992825534334849},
              {"x_m":3.3,"side":"left","axial_kn":-194.99999999999997,"shear_kn":-68.92639963387259,"moment_knm":-152.429245397847,"transverse_deflection_mm":-0.05542935233926637,"chord_relative_deflection_mm":-1.666960840196463e-15},
            ],
          },
          {
            element_id: "145e5b34-7a5c-46c1-80ff-bd55f5eaeb08",
            end_forces: {"M1":152.429245397847,"M2":-152.42924539784707,"N1":68.92639963387259,"N2":-68.92639963387259,"V1":195,"V2":195},
            extrema: {
              max_axial: {"x_m":0,"side":"right","axial_kn":-68.92639963387259,"shear_kn":195,"moment_knm":-152.429245397847,"transverse_deflection_mm":-0.17249698431845598,"chord_relative_deflection_mm":0},
              max_shear: {"x_m":0,"side":"right","axial_kn":-68.92639963387259,"shear_kn":195,"moment_knm":-152.429245397847,"transverse_deflection_mm":-0.17249698431845598,"chord_relative_deflection_mm":0},
              max_moment: {"x_m":3,"side":"interior","axial_kn":-68.92639963387259,"shear_kn":0,"moment_knm":140.070754602153,"transverse_deflection_mm":-5.4600678177362365,"chord_relative_deflection_mm":-5.28757083341778},
              min_moment: {"x_m":0,"side":"right","axial_kn":-68.92639963387259,"shear_kn":195,"moment_knm":-152.429245397847,"transverse_deflection_mm":-0.17249698431845598,"chord_relative_deflection_mm":0},
              max_tension: {"x_m":0,"side":"right","axial_kn":-68.92639963387259,"shear_kn":195,"moment_knm":-152.429245397847,"transverse_deflection_mm":-0.17249698431845598,"chord_relative_deflection_mm":0},
              max_compression: {"x_m":0,"side":"right","axial_kn":-68.92639963387259,"shear_kn":195,"moment_knm":-152.429245397847,"transverse_deflection_mm":-0.17249698431845598,"chord_relative_deflection_mm":0},
              max_transverse_deflection: {"x_m":2.999999999999999,"side":"interior","axial_kn":-68.92639963387259,"shear_kn":5.684341886080802e-14,"moment_knm":140.07075460215293,"transverse_deflection_mm":-5.460067817736238,"chord_relative_deflection_mm":-5.287570833417782},
              max_chord_relative_deflection: {"x_m":2.999999999999999,"side":"interior","axial_kn":-68.92639963387259,"shear_kn":5.684341886080802e-14,"moment_knm":140.07075460215293,"transverse_deflection_mm":-5.460067817736238,"chord_relative_deflection_mm":-5.287570833417782},
            },
            critical_stations: [
              {"x_m":0,"side":"right","axial_kn":-68.92639963387259,"shear_kn":195,"moment_knm":-152.429245397847,"transverse_deflection_mm":-0.17249698431845598,"chord_relative_deflection_mm":0},
              {"x_m":2.999999999999999,"side":"interior","axial_kn":-68.92639963387259,"shear_kn":5.684341886080802e-14,"moment_knm":140.07075460215293,"transverse_deflection_mm":-5.460067817736238,"chord_relative_deflection_mm":-5.287570833417782},
              {"x_m":3,"side":"interior","axial_kn":-68.92639963387259,"shear_kn":0,"moment_knm":140.070754602153,"transverse_deflection_mm":-5.4600678177362365,"chord_relative_deflection_mm":-5.28757083341778},
              {"x_m":6,"side":"left","axial_kn":-68.92639963387259,"shear_kn":-195,"moment_knm":-152.429245397847,"transverse_deflection_mm":-0.17249698431844562,"chord_relative_deflection_mm":1.0381235801548705e-14},
            ],
          },
        ],
      },
    ],
    concrete_checks: [
      {"notes":["Sectional screening only; reinforcement spacing, bar fit, anchorage, second-order effects and seismic detailing are not verified.","The tied-column interaction envelope uses a conservative constant φ=0.65."],"passed":false,"details":{"beta1":0.85,"shear":{"phi":0.75,"nu_kn":324.7094184,"vc_kn":140.2174646814881,"vu_kn":114.77462121805515,"shear_dcr":0.2501802238873715,"vs_max_kn":471.4728836317101,"vs_req_kn":12.815363609252074,"combination":"U2","phi_vn_max_kn":458.76776123489867,"concrete_branch":"NSR-10 C.11.2.1","av_over_s_min_mm2_per_mm":0.25,"av_over_s_req_mm2_per_mm":0.25},"ec_mpa":24870,"fc_mpa":28,"pm_interaction":{"phi":0.65,"alpha":0.8,"pu_kn":324.7094184,"rho_g":0.018666666666666668,"mu_knm":-253.82159805274767,"pm_dcr":1.1782661247278468,"rho_dcr":0.5357142857142857,"verified":true,"combination":"U2","phi_pn_max_kn":2433.2672000000002,"phi_mn_at_pu_knm":215.41958367968425,"phi_pn_tension_kn":764.4}},"element_id":"4b940eb1-5b0d-44bd-a7e4-a2f0c25829d4","governing_dcr":1.1782661247278468,"code_references":["NSR-10 C.8.5.1","NSR-10 C.10.2.7.3","NSR-10 C.9.3.2","NSR-10 C.11.2/C.11.4","NSR-10 C.10.3/C.10.9"]},
      {"notes":["Sectional screening only; reinforcement spacing, bar fit, anchorage, second-order effects and seismic detailing are not verified."],"passed":true,"details":{"beta1":0.85,"shear":{"phi":0.75,"nu_kn":114.77462121805515,"vc_kn":128.07723674906268,"vu_kn":324.7094184,"shear_dcr":0.7221179288981497,"vs_max_kn":471.4728836317101,"vs_req_kn":304.86865445093736,"combination":"U2","phi_vn_max_kn":449.6625902855796,"concrete_branch":"NSR-10 C.11.2.1","av_over_s_min_mm2_per_mm":0.25,"av_over_s_req_mm2_per_mm":1.6130616637615733},"ec_mpa":24870,"fc_mpa":28,"flexure":{"negative":{"phi":0.9,"mu_knm":253.82159805274762,"as_max_mm2":2438.4375,"as_min_mm2":450,"as_req_mm2":1675.7229818633791,"combination":"U2","flexure_dcr":0.7279647166000929,"as_design_mm2":1675.7229818633791,"phi_mn_max_knm":348.67294013671875,"as_tension_controlled_max_mm2":2438.4375},"positive":{"phi":0.9,"mu_knm":233.2425295472524,"as_max_mm2":2438.4375,"as_min_mm2":450,"as_req_mm2":1522.7646352268678,"combination":"U2","flexure_dcr":0.6689435935458463,"as_design_mm2":1522.7646352268678,"phi_mn_max_knm":348.67294013671875,"as_tension_controlled_max_mm2":2438.4375}},"service_deflection":{"note":"Immediate D+L is informational; the long-term multiplier λ_Δ for creep/shrinkage is deferred.","live_dcr":0.31725425000506685,"live_limit_mm":16.666666666666668,"immediate_live_mm":5.287570833417782,"immediate_total_mm":5.574758654108137,"total_limit_checked":false}},"element_id":"145e5b34-7a5c-46c1-80ff-bd55f5eaeb08","governing_dcr":0.7279647166000929,"code_references":["NSR-10 C.8.5.1","NSR-10 C.10.2.7.3","NSR-10 C.9.3.2","NSR-10 C.11.2/C.11.4","NSR-10 C.10.3/C.10.5","NSR-10 Table C.9.5(b)"]},
      {"notes":["Sectional screening only; reinforcement spacing, bar fit, anchorage, second-order effects and seismic detailing are not verified.","The tied-column interaction envelope uses a conservative constant φ=0.65."],"passed":false,"details":{"beta1":0.85,"shear":{"phi":0.75,"nu_kn":324.7094184,"vc_kn":140.2174646814881,"vu_kn":114.77462121805515,"shear_dcr":0.2501802238873715,"vs_max_kn":471.4728836317101,"vs_req_kn":12.815363609252074,"combination":"U2","phi_vn_max_kn":458.76776123489867,"concrete_branch":"NSR-10 C.11.2.1","av_over_s_min_mm2_per_mm":0.25,"av_over_s_req_mm2_per_mm":0.25},"ec_mpa":24870,"fc_mpa":28,"pm_interaction":{"phi":0.65,"alpha":0.8,"pu_kn":324.7094184,"rho_g":0.018666666666666668,"mu_knm":253.82159805274762,"pm_dcr":1.1782661247278465,"rho_dcr":0.5357142857142857,"verified":true,"combination":"U2","phi_pn_max_kn":2433.2672000000002,"phi_mn_at_pu_knm":215.41958367968425,"phi_pn_tension_kn":764.4}},"element_id":"26540c92-0757-4725-80a6-4110c2b765f8","governing_dcr":1.1782661247278465,"code_references":["NSR-10 C.8.5.1","NSR-10 C.10.2.7.3","NSR-10 C.9.3.2","NSR-10 C.11.2/C.11.4","NSR-10 C.10.3/C.10.9"]},
    ],
    sign_conventions: {"stations":"Axial force is positive in tension; bending moment is positive in sagging.","end_forces":"Local nodal actions on the member in local DOF order."},
  },
};

export const previousRun: AnalysisRun = {
  id: "a279822a-bad9-4710-9bed-ee7b538ee21d",
  project_id: "d058e7da-aacc-4f09-b36d-13172d5c13a9",
  document_revision: 1,
  design_code: "ACI-318",
  status: "completed",
  summary: {"notes":["Results are linear-elastic 2D frame and sectional screening calculations, not a code compliance certification."],"passed":true,"node_count":4,"member_count":3,"governing_dcr":0.5357142857142857,"combination_count":4},
  created_at: "2026-12-30T17:52:06.555210Z",
  analytical_model: { ...model, loads: [{"load_id":"e47038dc-3796-4dcf-8253-bf6a4c781a55","load_case_id":"bf392a7a-9993-4285-93dd-26a9ea3c270f","category":"L","kind":"distributed","element_id":"145e5b34-7a5c-46c1-80ff-bd55f5eaeb08","node_id":null,"x":0,"y":-12,"moment_knm":0,"position_m":null},{"load_id":null,"load_case_id":null,"category":"D","kind":"distributed","element_id":"4b940eb1-5b0d-44bd-a7e4-a2f0c25829d4","node_id":null,"x":0,"y":-3.530394,"moment_knm":0,"position_m":null},{"load_id":null,"load_case_id":null,"category":"D","kind":"distributed","element_id":"145e5b34-7a5c-46c1-80ff-bd55f5eaeb08","node_id":null,"x":0,"y":-3.530394,"moment_knm":0,"position_m":null},{"load_id":null,"load_case_id":null,"category":"D","kind":"distributed","element_id":"26540c92-0757-4725-80a6-4110c2b765f8","node_id":null,"x":0,"y":-3.530394,"moment_knm":0,"position_m":null}], notes: ["2D centerline frame: x/y are the stored endpoints; only coincident endpoints are connected. This does not infer elevations, connect member crossings, or convert slab/wall loads into tributary loads.","Section dimensions are stored in metres, independently of coordinate_unit.","ASCE 7-22: Ev = 0 because no vertical seismic load case was supplied."] },
  results: {
    combinations: [
      {
        reactions: {"N1":{"fx_kn":24.852179849556705,"fy_kn":84.28977864000002,"mz_knm":-27.052134062134535},"N4":{"fx_kn":-24.85217984955671,"fy_kn":84.28977864000004,"mz_knm":27.052134062134552}},
        combination: {"id":"U2","kind":"ultimate","factors":{"D":1.2,"L":1.6},"reference":"ASCE 7-22 §2.3.1 (2)"},
        displacements: {"N1":{"ux_m":0,"uy_m":0,"rz_rad":0},"N2":{"ux_m":0.000019985669360319274,"uy_m":-0.00006837921863449941,"rz_rad":-0.0005924963651087063},"N3":{"ux_m":-0.000019985669360318765,"uy_m":-0.00006837921863449942,"rz_rad":0.0005924963651087062},"N4":{"ux_m":0,"uy_m":0,"rz_rad":0}},
        equilibrium_residual: {"fx_kn":-3.552713678800501e-15,"fy_kn":4.973799150320701e-14,"mz_knm":2.7711166694643907e-13},
        members: [
          {
            element_id: "145e5b34-7a5c-46c1-80ff-bd55f5eaeb08",
            end_forces: {"M1":54.960059441402585,"M2":-54.9600594414026,"N1":24.852179849556702,"N2":-24.852179849556702,"V1":70.30941840000001,"V2":70.30941840000001},
            extrema: {
              max_axial: {"x_m":0,"side":"right","axial_kn":-24.852179849556702,"shear_kn":70.30941840000001,"moment_knm":-54.960059441402585,"transverse_deflection_mm":-0.06837921863449942,"chord_relative_deflection_mm":0},
              max_shear: {"x_m":0,"side":"right","axial_kn":-24.852179849556702,"shear_kn":70.30941840000001,"moment_knm":-54.960059441402585,"transverse_deflection_mm":-0.06837921863449942,"chord_relative_deflection_mm":0},
              max_moment: {"x_m":2.999999999999999,"side":"interior","axial_kn":-24.852179849556702,"shear_kn":1.4210854715202004e-14,"moment_knm":50.50406815859742,"transverse_deflection_mm":-1.974871680410948,"chord_relative_deflection_mm":-1.9064924617764487},
              min_moment: {"x_m":0,"side":"right","axial_kn":-24.852179849556702,"shear_kn":70.30941840000001,"moment_knm":-54.960059441402585,"transverse_deflection_mm":-0.06837921863449942,"chord_relative_deflection_mm":0},
              max_tension: {"x_m":0,"side":"right","axial_kn":-24.852179849556702,"shear_kn":70.30941840000001,"moment_knm":-54.960059441402585,"transverse_deflection_mm":-0.06837921863449942,"chord_relative_deflection_mm":0},
              max_compression: {"x_m":0,"side":"right","axial_kn":-24.852179849556702,"shear_kn":70.30941840000001,"moment_knm":-54.960059441402585,"transverse_deflection_mm":-0.06837921863449942,"chord_relative_deflection_mm":0},
              max_transverse_deflection: {"x_m":2.999999999999999,"side":"interior","axial_kn":-24.852179849556702,"shear_kn":1.4210854715202004e-14,"moment_knm":50.50406815859742,"transverse_deflection_mm":-1.974871680410948,"chord_relative_deflection_mm":-1.9064924617764487},
              max_chord_relative_deflection: {"x_m":2.999999999999999,"side":"interior","axial_kn":-24.852179849556702,"shear_kn":1.4210854715202004e-14,"moment_knm":50.50406815859742,"transverse_deflection_mm":-1.974871680410948,"chord_relative_deflection_mm":-1.9064924617764487},
            },
            critical_stations: [
              {"x_m":0,"side":"right","axial_kn":-24.852179849556702,"shear_kn":70.30941840000001,"moment_knm":-54.960059441402585,"transverse_deflection_mm":-0.06837921863449942,"chord_relative_deflection_mm":0},
              {"x_m":2.999999999999999,"side":"interior","axial_kn":-24.852179849556702,"shear_kn":1.4210854715202004e-14,"moment_knm":50.50406815859742,"transverse_deflection_mm":-1.974871680410948,"chord_relative_deflection_mm":-1.9064924617764487},
              {"x_m":3,"side":"interior","axial_kn":-24.852179849556702,"shear_kn":0,"moment_knm":50.50406815859742,"transverse_deflection_mm":-1.9748716804109476,"chord_relative_deflection_mm":-1.9064924617764483},
              {"x_m":6,"side":"left","axial_kn":-24.852179849556702,"shear_kn":-70.30941840000001,"moment_knm":-54.960059441402564,"transverse_deflection_mm":-0.06837921863449845,"chord_relative_deflection_mm":9.75781955236954e-16},
            ],
          },
        ],
      },
    ],
    concrete_checks: [
      {"notes":["Sectional screening only; reinforcement spacing, bar fit, anchorage, second-order effects and seismic detailing are not verified.","The tied-column interaction envelope uses a conservative constant φ=0.65."],"passed":true,"details":{"beta1":0.85,"shear":{"phi":0.75,"nu_kn":70.30941840000003,"vc_kn":131.98639793786472,"vu_kn":24.852179849556705,"shear_dcr":0.05491048163717497,"vs_max_kn":471.4728836317101,"vs_req_kn":0,"combination":"U2","phi_vn_max_kn":452.59446117718113,"concrete_branch":"ACI 318-19 Table 22.5.5.1(a); assumes Av ≥ Av,min","av_over_s_min_mm2_per_mm":0.25,"av_over_s_req_mm2_per_mm":0.25},"ec_mpa":24870,"fc_mpa":28,"pm_interaction":{"phi":0.65,"alpha":0.8,"pu_kn":70.30941840000003,"rho_g":0.018666666666666668,"mu_knm":-54.960059441402585,"pm_dcr":0.3243183015486407,"rho_dcr":0.5357142857142857,"verified":true,"combination":"U2","phi_pn_max_kn":2433.2672000000002,"phi_mn_at_pu_knm":169.46333024983412,"phi_pn_tension_kn":764.4}},"element_id":"4b940eb1-5b0d-44bd-a7e4-a2f0c25829d4","governing_dcr":0.5357142857142857,"code_references":["ACI 318-19 §19.2.2","ACI 318-19 Table 22.2.2.4.3","ACI 318-19 §21.2","ACI 318-19 Table 22.5.5.1","ACI 318-19 §10.6.1/§22.4"]},
      {"notes":["Sectional screening only; reinforcement spacing, bar fit, anchorage, second-order effects and seismic detailing are not verified."],"passed":true,"details":{"beta1":0.85,"shear":{"phi":0.75,"nu_kn":24.852179849556702,"vc_kn":125.16781215529824,"vu_kn":70.30941840000001,"shear_dcr":0.1571228577969242,"vs_max_kn":471.4728836317101,"vs_req_kn":0,"combination":"U2","phi_vn_max_kn":447.48052184025624,"concrete_branch":"ACI 318-19 Table 22.5.5.1(a); assumes Av ≥ Av,min","av_over_s_min_mm2_per_mm":0.25,"av_over_s_req_mm2_per_mm":0.25},"ec_mpa":24870,"fc_mpa":28,"flexure":{"negative":{"phi":0.9,"mu_knm":54.960059441402585,"as_max_mm2":2438.4375,"as_min_mm2":450,"as_req_mm2":330.2320672082293,"combination":"U2","flexure_dcr":0.1868512110726643,"as_design_mm2":450,"phi_mn_max_knm":345.17437500000005,"as_tension_controlled_max_mm2":2408.333333333334},"positive":{"phi":0.9,"mu_knm":50.50406815859742,"as_max_mm2":2438.4375,"as_min_mm2":450,"as_req_mm2":302.9049251663642,"combination":"U2","flexure_dcr":0.1868512110726643,"as_design_mm2":450,"phi_mn_max_knm":345.17437500000005,"as_tension_controlled_max_mm2":2408.333333333334}},"service_deflection":{"note":"Immediate D+L is informational; the long-term multiplier λ_Δ for creep/shrinkage is deferred.","live_dcr":0.05857001538555081,"live_limit_mm":16.666666666666668,"immediate_live_mm":0.9761669230925135,"immediate_total_mm":1.2633547437828694,"total_limit_checked":false}},"element_id":"145e5b34-7a5c-46c1-80ff-bd55f5eaeb08","governing_dcr":0.1868512110726643,"code_references":["ACI 318-19 §19.2.2","ACI 318-19 Table 22.2.2.4.3","ACI 318-19 §21.2","ACI 318-19 Table 22.5.5.1","ACI 318-19 §9.3.3/§9.6.1","ACI 318-19 Table 24.2.2"]},
      {"notes":["Sectional screening only; reinforcement spacing, bar fit, anchorage, second-order effects and seismic detailing are not verified.","The tied-column interaction envelope uses a conservative constant φ=0.65."],"passed":true,"details":{"beta1":0.85,"shear":{"phi":0.75,"nu_kn":70.30941840000004,"vc_kn":131.98639793786472,"vu_kn":24.85217984955671,"shear_dcr":0.054910481637174983,"vs_max_kn":471.4728836317101,"vs_req_kn":0,"combination":"U2","phi_vn_max_kn":452.59446117718113,"concrete_branch":"ACI 318-19 Table 22.5.5.1(a); assumes Av ≥ Av,min","av_over_s_min_mm2_per_mm":0.25,"av_over_s_req_mm2_per_mm":0.25},"ec_mpa":24870,"fc_mpa":28,"pm_interaction":{"phi":0.65,"alpha":0.8,"pu_kn":70.30941840000004,"rho_g":0.018666666666666668,"mu_knm":54.96005944140258,"pm_dcr":0.32431830154864066,"rho_dcr":0.5357142857142857,"verified":true,"combination":"U2","phi_pn_max_kn":2433.2672000000002,"phi_mn_at_pu_knm":169.46333024983412,"phi_pn_tension_kn":764.4}},"element_id":"26540c92-0757-4725-80a6-4110c2b765f8","governing_dcr":0.5357142857142857,"code_references":["ACI 318-19 §19.2.2","ACI 318-19 Table 22.2.2.4.3","ACI 318-19 §21.2","ACI 318-19 Table 22.5.5.1","ACI 318-19 §10.6.1/§22.4"]},
    ],
    sign_conventions: {"stations":"Axial force is positive in tension; bending moment is positive in sagging.","end_forces":"Local nodal actions on the member in local DOF order."},
  },
};

export const previousSummary: AnalysisRunSummary = {
  id: "a279822a-bad9-4710-9bed-ee7b538ee21d",
  project_id: "d058e7da-aacc-4f09-b36d-13172d5c13a9",
  document_revision: 1,
  design_code: "ACI-318",
  status: "completed",
  summary: {"notes":["Results are linear-elastic 2D frame and sectional screening calculations, not a code compliance certification."],"passed":true,"node_count":4,"member_count":3,"governing_dcr":0.5357142857142857,"combination_count":4},
  created_at: "2026-12-30T17:52:06.555210Z",
};
