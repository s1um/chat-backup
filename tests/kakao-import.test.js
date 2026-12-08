// 카카오톡 txt 불러오기
const { writeFixtures } = require('./lib/fixtures');

module.exports = async ({ app, check }) => {
    const { ev, until, sleep, upload } = app;
    const F = writeFixtures(app.tmp);
    const loadingOff = `!document.getElementById('png-loading').classList.contains('show')`;
    const texts = `[...document.querySelectorAll('#messages-container .message .msg-text')].map(e => e.textContent)`;

    await app.load();
    await ev(`document.getElementById('import-divider-check').checked = true`);
    await upload('#load-kakao-input', F.kakao);
    await sleep(300);
    await until(loadingOff);
    const t = await ev(texts);
    check('메시지와 여러 줄 메시지', JSON.stringify(t) === JSON.stringify(['안녕', '반가워\n둘째 줄']), JSON.stringify(t));
    check('날짜 구분선', JSON.stringify(await ev(`[...document.querySelectorAll('.system-message')].map(e => e.textContent)`)) === '["2026년 10월 14일 수요일"]');
    check('발화자: 제목의 이름은 상대방, 나머지는 나', await ev(`speakers[0].name === '영희' && speakers[1].name === '철수'`), await ev(`speakers.map(s => s.name).join(',')`));
    check('안내 문구', (await ev(`document.getElementById('toast').textContent`)) === '카카오톡 대화를 불러왔습니다. (메시지 2개, 발화자 추가: 철수)');

    await app.load();
    await upload('#load-kakao-input', F.kakao);
    await sleep(300);
    await until(loadingOff);
    check('날짜 구분선 끄기', await ev(`document.querySelectorAll('.system-message').length`) === 0);

    // 모바일 내보내기 형식
    await app.load();
    await ev(`document.getElementById('import-divider-check').checked = true`);
    await upload('#load-kakao-input', F.kakaoMobile);
    await sleep(300);
    await until(loadingOff);
    const mt = await ev(texts);
    check('모바일: 메시지와 여러 줄 메시지', JSON.stringify(mt) === JSON.stringify(['안녕', '반가워\n(10/14 19:00 ~ 10/15 23:59)', ':)']), JSON.stringify(mt));
    const md = await ev(`[...document.querySelectorAll('.system-message')].map(e => e.textContent)`);
    check('모바일: 날짜 구분선', JSON.stringify(md) === '["2026년 10월 14일 수요일","2026년 10월 15일 목요일"]', JSON.stringify(md));
    check('모바일: 발화자', await ev(`speakers[0].name === '영희' && speakers[1].name === '철수'`), await ev(`speakers.map(s => s.name).join(',')`));
};
