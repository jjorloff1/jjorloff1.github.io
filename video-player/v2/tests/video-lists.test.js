const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.resolve(__dirname, '../js/video-lists.js'), 'utf8');

function loadCatalog() {
  const window = {};
  const context = vm.createContext({
    window,
    localStorage: { getItem() { return null; }, setItem() {} },
    Papa: {
      parse(text) {
        const [header, ...lines] = text.trim().split(/\r?\n/);
        const keys = header.split(',');
        return { data: lines.map((line) => Object.fromEntries(
          keys.map((key, index) => [key, line.split(',')[index] ?? ''])
        )) };
      }
    }
  });
  vm.runInContext(SOURCE, context, { filename: 'js/video-lists.js' });
  return window.VideoCatalog;
}

test('CSV normalization handles valid dates, invalid dates, and explicit false membership', () => {
  const catalog = loadCatalog();
  const rows = catalog.parseCsvText([
    'video_id,upload_date,is_members_only',
    'a,2024-02-29,false',
    'b,2024-02-30,true',
    'c,not-a-date,FALSE'
  ].join('\n'));

  assert.deepEqual(JSON.parse(JSON.stringify(rows)), [
    { video_id: 'a', upload_date: '2024-02-29', is_members_only: false },
    { video_id: 'b', upload_date: null, is_members_only: true },
    { video_id: 'c', upload_date: null, is_members_only: false }
  ]);
});

test('CSV normalization supplies safe defaults when new columns are absent', () => {
  const catalog = loadCatalog();
  const rows = catalog.parseCsvText('video_id,title\na,Older list');
  assert.deepEqual(JSON.parse(JSON.stringify(rows)), [
    { video_id: 'a', title: 'Older list', upload_date: null, is_members_only: false }
  ]);
});
