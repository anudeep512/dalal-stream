// Tech-tree layout for the Flink roadmap: tiers (columns, left to right) and prerequisites (edges).
// Content stays in the phase modules; this file only decides where each topic sits and what it builds on.
// P26–P33 are the Market build topics (NSE/BSE → Kafka → Flink → SQLite), each placed in the column whose concepts it needs.
export const tiers = [
  { name: 'Ground', sub: 'Java, APIs, time, state, theory · market feeds, SQLite, replay', color: '#4F9C8B', ink: '#2B6B5D', phases: ['00', '26', '01', '02', '27', '03', '28', '04', '05', '06'] },
  { name: 'Language', sub: 'Types and the SQL planner · market SQL', color: '#D69A1E', ink: '#8A5F07', phases: ['07', '08', '09', '29'] },
  { name: 'Engine', sub: 'Graphs, cluster, tasks, network, memory', color: '#D9693A', ink: '#9A3F17', phases: ['10', '11', '12', '13', '14'] },
  { name: 'State', sub: 'Backends and checkpoints · order books and chains', color: '#C2475F', ink: '#8E2338', phases: ['15', '16', '30'] },
  { name: 'Connect', sub: 'Sources, sinks, testing · market connectors', color: '#5679C9', ink: '#2F4F9A', phases: ['17', '18', '31', '23'] },
  { name: 'Production', sub: 'Deploy and run at 1B+ events · the live platform', color: '#8A63CF', ink: '#5C3A9C', phases: ['19', '20', '21', '22', '32'] },
  { name: 'Mastery', sub: 'Batch and Flink 2.x · corporate events intelligence', color: '#2E8FB0', ink: '#16627D', phases: ['24', '25', '33'] },
];
export const prereqs = {
  '00': [], '01': ['00'], '02': ['01'], '03': ['01'], '04': ['03'], '05': ['04'], '06': ['00'],
  '07': ['01', '06'], '08': ['02', '07'], '09': ['08', '03'],
  '10': ['07', '06'], '11': ['10'], '12': ['10'], '13': ['12'], '14': ['12'],
  '15': ['04', '12'], '16': ['15', '13'],
  '17': ['16', '03'], '18': ['17', '09'], '23': ['06', '12'],
  '19': ['11'], '20': ['19'], '21': ['16', '14', '20'], '22': ['21', '07'],
  '24': ['11', '13'], '25': ['15', '16', '08'],
  // Market build
  '26': ['00'], '27': ['02'], '28': ['03', '26'], '29': ['09', '27'],
  '30': ['15', '28'], '31': ['17', '27'], '32': ['21', '31'], '33': ['09', '25'],
};
