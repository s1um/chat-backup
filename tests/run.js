// 사용법
//   node tests/run.js                      전체 테스트
//   node tests/run.js parsers              이름에 'parsers'가 들어간 테스트만
//   node tests/run.js --update-snapshots   파서 스냅샷을 현재 결과로 다시 기록
const fs = require('fs');
const path = require('path');
const { openApp } = require('./lib/browser');

const args = process.argv.slice(2);
const updateSnapshots = args.includes('--update-snapshots');
const filters = args.filter(a => !a.startsWith('--'));

const files = fs.readdirSync(__dirname)
    .filter(f => f.endsWith('.test.js'))
    .filter(f => !filters.length || filters.some(q => f.includes(q)))
    .sort();

(async () => {
    let passed = 0, failed = 0;
    for (const file of files) {
        console.log(`\n▶ ${file}`);
        const check = (name, ok, info = '') => {
            if (ok) passed++; else failed++;
            console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${info !== '' ? `  → ${info}` : ''}`);
        };
        const app = await openApp();
        try {
            await require(path.join(__dirname, file))({ app, check, updateSnapshots });
            check('페이지 오류 없음', app.errors.length === 0, app.errors.join(' / ').slice(0, 300));
        } catch (err) {
            check('테스트 실행', false, err.stack || String(err));
        } finally {
            await app.close();
        }
    }
    console.log(`\n${passed}/${passed + failed} passed`);
    process.exit(failed ? 1 : 0);
})();
