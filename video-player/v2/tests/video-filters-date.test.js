const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.resolve(__dirname, '../js/video-filters.js'), 'utf8');

function loadFilters(values = {}) {
  const ids = [
    'showExcluded', 'showExcludedOnly', 'hidePlayed', 'filterChannel',
    'filterTitleIncludes', 'filterTitleExcludes', 'filterMinDuration', 'filterMaxDuration',
    'filterMinRaw', 'filterMaxRaw', 'filterMinScaled', 'filterMaxScaled',
    'filterUploadDateMode', 'filterUploadDateFrom', 'filterUploadDateTo',
    'filterMinAgeDays', 'filterMaxAgeDays', 'filterMembersOnly',
    'filterUploadDateValidation', 'uploadDateRangeControls', 'uploadDateAgeControls', 'sortVideos'
  ];
  const elements = Object.fromEntries(ids.map((id) => [id, {
    value: '', checked: false, selectedOptions: [], hidden: false,
    setAttribute() {}, ...values[id]
  }]));
  const window = {};
  const context = vm.createContext({
    window,
    document: {
      getElementById(id) { return elements[id] || null; },
      querySelectorAll() { return []; }
    },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    JSON,
    Date,
    setTimeout,
    clearTimeout
  });
  vm.runInContext(SOURCE, context, { filename: 'js/video-filters.js' });
  return { filters: window.VideoFilters, elements };
}

function ids(filters, data, now) {
  return filters.filterData(data, { now }).map((video) => video.video_id);
}

const videos = [
  { video_id: 'old', upload_date: '2024-03-09', is_members_only: false },
  { video_id: 'today', upload_date: '2024-03-10', is_members_only: true },
  { video_id: 'future', upload_date: '2024-03-11', is_members_only: false },
  { video_id: 'unknown', upload_date: null, is_members_only: false }
];

test('date ranges are inclusive, one-sided, and exclude unknown dates when bounded', () => {
  let loaded = loadFilters({
    filterUploadDateMode: { value: 'range' },
    filterUploadDateFrom: { value: '2024-03-09' },
    filterUploadDateTo: { value: '2024-03-10' }
  });
  assert.deepEqual(ids(loaded.filters, videos, new Date(2024, 2, 10)), ['old', 'today']);

  loaded = loadFilters({
    filterUploadDateMode: { value: 'range' },
    filterUploadDateTo: { value: '2024-03-09' }
  });
  assert.deepEqual(ids(loaded.filters, videos, new Date(2024, 2, 10)), ['old']);
});

test('relative age uses calendar days across the DST boundary and excludes future dates', () => {
  const { filters } = loadFilters({
    filterUploadDateMode: { value: 'age' },
    filterMinAgeDays: { value: '0' },
    filterMaxAgeDays: { value: '1' }
  });
  // March 10, 2024 is the US daylight-saving transition; March 9 is still one calendar day ago.
  assert.deepEqual(ids(filters, videos, new Date(2024, 2, 10, 12)), ['old', 'today']);
});

test('invalid age ranges produce no matches and membership combines with date filtering', () => {
  let loaded = loadFilters({
    filterUploadDateMode: { value: 'age' },
    filterMinAgeDays: { value: '3' },
    filterMaxAgeDays: { value: '1' }
  });
  assert.deepEqual(ids(loaded.filters, videos, new Date(2024, 2, 10)), []);
  assert.match(loaded.elements.filterUploadDateValidation.textContent, /Minimum age/);

  loaded = loadFilters({
    filterUploadDateMode: { value: 'range' },
    filterUploadDateFrom: { value: '2024-03-09' },
    filterUploadDateTo: { value: '2024-03-10' },
    filterMembersOnly: { value: 'yes' }
  });
  assert.deepEqual(ids(loaded.filters, videos, new Date(2024, 2, 10)), ['today']);
});
