// JK로또 당첨번호 갱신 스크립트 (GitHub Actions에서 실행, Node 18+)
// data/draws.js 의 마지막 회차 이후 결과를 동행복권에서 받아 덧붙입니다.
import fs from 'node:fs';

const FILE = new URL('../data/draws.js', import.meta.url);
const API = 'https://www.dhlottery.co.kr/lt645/selectPstLt645InfoNew.do';
const src = fs.readFileSync(FILE, 'utf8');
const rows = JSON.parse(src.slice(src.indexOf('['), src.lastIndexOf(']') + 1));
const have = new Map(rows.map(r => [r[0], r]));
let last = Math.max(...have.keys());
const before = last;

for (let guard = 0; guard < 30; guard++) {
  const res = await fetch(`${API}?srchDir=center&srchLtEpsd=${last}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; JKLottoUpdater/1.0)', Accept: 'application/json' }
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  const list = (json && json.data && json.data.list) || [];
  const fresh = list.filter(d => Number(d.ltEpsd) > last);
  if (!fresh.length) break;
  for (const d of fresh) {
    const nums = [d.tm1WnNo, d.tm2WnNo, d.tm3WnNo, d.tm4WnNo, d.tm5WnNo, d.tm6WnNo].map(Number).sort((a, b) => a - b);
    if (nums.some(n => !(n >= 1 && n <= 45))) continue;
    have.set(Number(d.ltEpsd), [Number(d.ltEpsd), String(d.ltRflYmd), ...nums, Number(d.bnsWnNo), Number(d.rnk1WnNope) || 0, Number(d.rnk1WnAmt) || 0]);
  }
  last = Math.max(...have.keys());
}

if (last === before) { console.log('no new draws (latest ' + last + ')'); process.exit(0); }
const out = [...have.values()].sort((a, b) => a[0] - b[0]).map(r => JSON.stringify(r)).join(',\n');
fs.writeFileSync(FILE, '// draw, yyyymmdd, n1..n6, bonus, rank1 count, rank1 amount\nwindow.LOTTO_DRAWS=[\n' + out + '\n];\n');
console.log('updated ' + before + ' -> ' + last);
