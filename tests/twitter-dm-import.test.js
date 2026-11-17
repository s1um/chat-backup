// 트위터 DM 불러오기: 안내 팝업 → 파일 선택 → 대화 선택 → 화면 출력
const { writeFixtures } = require('./lib/fixtures');

const localDay = iso => {
    const d = new Date(iso);
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;
};

module.exports = async ({ app, check }) => {
    const { ev, until, sleep, upload } = app;
    const F = writeFixtures(app.tmp);
    const pickerOpen = `document.getElementById('dm-picker-overlay').classList.contains('show')`;
    const guideOpen  = `document.getElementById('dm-guide-overlay').classList.contains('show')`;
    const loadingOff = `!document.getElementById('png-loading').classList.contains('show')`;
    const toast      = `document.getElementById('toast').textContent`;
    const texts      = `[...document.querySelectorAll('#messages-container .message .msg-text')].map(e => e.textContent)`;
    const search = q => ev(`(() => { const s = document.getElementById('dm-picker-search'); s.value = ${JSON.stringify(q)}; s.dispatchEvent(new Event('input')); })()`);
    const confirm = async () => {
        await ev(`document.getElementById('dm-picker-confirm-btn').click()`);
        await sleep(50);
        return until(loadingOff, 120000);
    };

    // 1. 안내 팝업
    await app.load();
    await ev(`window.__picks = 0; document.getElementById('load-twitter-dm-input').click = () => { window.__picks++; }`);
    check('안내: 처음엔 닫혀 있음', !(await ev(guideOpen)));
    await ev(`document.getElementById('load-twitter-dm-btn').click()`);
    check('안내: 버튼을 누르면 열리고 파일 창은 아직 안 열림', await ev(guideOpen) && await ev('window.__picks') === 0);
    const guide = await ev(`document.querySelector('.dm-guide-modal').textContent`);
    check('안내: 문구', guide.includes('설정 → 계정 → 내 데이터 기록 파일 다운로드') && guide.includes('data/direct-messages.js'));
    await ev(`document.getElementById('dm-guide-close-btn').click()`);
    check('안내: X로 닫기', !(await ev(guideOpen)) && await ev('window.__picks') === 0);
    await ev(`document.getElementById('load-twitter-dm-btn').click()`);
    await ev(`document.getElementById('dm-guide-overlay').click()`);
    check('안내: 바깥 클릭으로 닫기', !(await ev(guideOpen)) && await ev('window.__picks') === 0);
    await ev(`document.getElementById('load-twitter-dm-btn').click()`);
    await ev(`document.getElementById('dm-guide-file-btn').click()`);
    check('안내: 파일 선택 → 팝업 닫히고 파일 창 열림', !(await ev(guideOpen)) && await ev('window.__picks') === 1);

    // 2. 대용량 파일: 쪼개진 대화 병합, 시간순, 미디어 표시
    await app.load();
    await upload('#load-twitter-dm-input', F.big);
    check('대용량: 대화 선택 창 열림', await until(pickerOpen));
    check('대용량: 쪼개진 대화를 합침 (21개)', await ev(`document.querySelectorAll('.dm-picker-item').length`) === 21);
    check('대용량: 내 ID 자동 판별', await ev(`document.getElementById('dm-self-row').hidden`));
    check('대용량: 선택 전엔 불러오기 비활성', await ev(`document.getElementById('dm-picker-confirm-btn').disabled`));
    await search('200');
    check('대용량: ID 검색', await ev(`document.querySelectorAll('.dm-picker-item').length`) === 1);
    await ev(`document.querySelector('.dm-picker-item').click()`);
    await ev(`document.getElementById('dm-partner-name').value = '테스트상대'`);
    check('대용량: 불러오기 완료', await confirm());
    const t = await ev(texts);
    check('대용량: 메시지 수', t.length === 2500, t.length);
    check('대용량: 내 메시지 수', await ev(`document.querySelectorAll('#messages-container .message.speaker-0').length`) === 834);
    check('대용량: 시간순 정렬', t[0] === '[사진]' && t[1] === '메시지 1' && t[2499] === '메시지 2499');
    check('대용량: 사진 50개, t.co 링크 없음', t.filter(x => x === '[사진]').length === 50 && !t.some(x => x.includes('t.co/')));
    check('대용량: DM 탭으로 전환', await ev(`document.querySelector('.log-tab.active').dataset.type`) === 'twitter');
    check('대용량: 안내 문구', (await ev(toast)) === '트위터 DM 대화를 불러왔습니다. (메시지 2500개, 상대방: 테스트상대)', await ev(toast));

    // 3. 본문 정리, 날짜 구분선, 이름 처리
    await app.load();
    await ev(`document.getElementById('import-divider-check').checked = true`);
    await upload('#load-twitter-dm-input', F.multi);
    await until(pickerOpen);
    const titles = await ev(`[...document.querySelectorAll('.dm-picker-item-title')].map(e => e.textContent)`);
    check('목록: 최근 대화순, 나와의 대화 표시', JSON.stringify(titles) === JSON.stringify(['ID 200', 'ID 300', '나와의 대화']), titles.join(' | '));
    check('목록: 미리보기는 텍스트로만 표시', await ev(`!document.querySelector('.dm-picker-item-preview b')`));
    await search('없는말');
    check('목록: 검색 결과 없음 표시', await ev(`!!document.querySelector('.dm-picker-empty')`));
    await search('');
    await ev(`document.querySelector('.dm-picker-item').click()`);
    await ev(`document.getElementById('dm-partner-name').value = '나'`);
    await ev(`document.getElementById('dm-picker-confirm-btn').click()`);
    check('이름: 내 이름과 같으면 거부', await ev(pickerOpen));
    await ev(`document.getElementById('dm-partner-name').value = '민수'`);
    await confirm();
    const mt = await ev(texts);
    check('본문 정리: 줄바꿈·미디어·링크·HTML 엔티티',
        JSON.stringify(mt) === JSON.stringify(['첫 메시지\n둘째 줄', '[동영상]\n영상이야', '[사진]', '링크 https://example.com/page 봐봐', '<b>xss</b> <태그> A&B']),
        JSON.stringify(mt));
    check('본문 정리: HTML이 실행되지 않음', await ev(`!document.querySelector('#messages-container b')`));
    const days = ['2026-03-01T08:00:00.000Z', '2026-03-02T15:30:00.000Z'].map(localDay);
    const dividers = await ev(`[...document.querySelectorAll('.system-message')].map(e => e.textContent)`);
    check('날짜 구분선: 로컬 시간 기준', dividers[0] === days[0] && dividers.includes(days[1]), dividers.join(' | '));
    check('이름: 비어 있던 상대방 A를 재사용', await ev(`speakers.length === 2 && speakers[1].name === '민수'`));

    // 4. 이어 붙이기: 이름을 비우면 기본 이름으로 새 발화자 / 나와의 대화
    await upload('#load-twitter-dm-input', F.multi);
    await until(pickerOpen);
    await ev(`document.querySelectorAll('.dm-picker-item')[1].click()`);
    await confirm();
    check('이어 붙이기: 기본 이름으로 새 발화자', await ev(`speakers.length === 3 && speakers[2].name === '상대방 300'`), await ev(`speakers.map(s => s.name).join(',')`));
    await upload('#load-twitter-dm-input', F.multi);
    await until(pickerOpen);
    await ev(`document.querySelectorAll('.dm-picker-item')[2].click()`);
    check('나와의 대화: 이름 입력란 숨김', await ev(`document.getElementById('dm-name-row').hidden`));
    await confirm();
    check('나와의 대화: 내 메시지로 표시', await ev(`[...document.querySelectorAll('.message.speaker-0 .msg-text')].some(e => e.textContent === '나에게 메모')`));

    // 5. 대화가 하나뿐인 파일 → 내 ID 직접 선택
    await app.load();
    await upload('#load-twitter-dm-input', F.single);
    await until(pickerOpen);
    check('대화 1개: 내 ID 선택란 표시, 자동 선택', !(await ev(`document.getElementById('dm-self-row').hidden`)) && !(await ev(`document.getElementById('dm-picker-confirm-btn').disabled`)));
    await ev(`(() => { const s = document.getElementById('dm-self-select'); s.value = '200'; s.dispatchEvent(new Event('change')); })()`);
    check('대화 1개: 선택한 ID 기준으로 상대 표시', await ev(`document.querySelector('.dm-picker-item-title').textContent`) === 'ID 100');
    await confirm();
    check('대화 1개: 발신자 연결', await ev(`document.querySelector('.message.speaker-0 .msg-text').textContent`) === '둘');

    // 6. 잘못된 파일, 취소
    for (const key of ['bad', 'group']) {
        await app.load();
        await upload('#load-twitter-dm-input', F[key]);
        await sleep(300);
        await until(loadingOff);
        check(`잘못된 파일(${key}): 안내 후 거부, 코드 실행 안 함`, !(await ev(pickerOpen)) && (await ev(toast)).includes('찾을 수 없습니다'));
    }
    await app.load();
    await upload('#load-twitter-dm-input', F.multi);
    await until(pickerOpen);
    await ev(`document.getElementById('dm-picker-close-btn').click()`);
    check('취소: 닫히고 메시지 추가 안 됨', !(await ev(pickerOpen)) && await ev(`document.querySelectorAll('.message').length`) === 0);
};
