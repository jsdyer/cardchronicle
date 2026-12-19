// Years, set types and release coverage are inferred from the reviewed edition.
export const defaults = {year: '1993', compare: '2023', type: 'main', medium: 'any'};
export const mainTypes = ['core', 'expansion'];
export const examples = [
  ['Thirty years apart', {}],
  ['The 2000s', {year:'2000', compare:'2009'}],
  ['Commander sets', {year:'2011', compare:'2022', type:'commander'}],
  ['Digital only', {year:'2015', compare:'2025', type:'all', medium:'digital'}]
];
export const maxSuggestions = 12;
