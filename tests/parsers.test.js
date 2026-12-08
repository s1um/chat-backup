// 붙여넣기 로그 파서: 로그 종류별 파싱 결과를 스냅샷(parsers.snapshot.json)과 비교
// 파싱 동작을 일부러 바꿨다면 `node tests/run.js parsers --update-snapshots`로 스냅샷을 다시 기록하고 diff를 확인
const fs = require('fs');
const path = require('path');

const SNAPSHOT = path.join(__dirname, 'parsers.snapshot.json');

// 발화자 초기 상태: 나, 상대방 A (+ 필요 시 추가), 현재 선택 발화자
const speakersSetup = (extra = [], current = 0) => `
    speakers.splice(2);
    ${extra.map(n => `createSpeaker(${JSON.stringify(n)});`).join(' ')}
    updateSpeakerDropdown();
    speakerSelect.value = '${current}';`;

const CASES = [
    { name: '카카오톡', type: 'kakao', text: `
철수 님과 카카오톡 대화
저장한 날짜 : 2026-10-14 10:00:00

--------------- 2026년 10월 14일 수요일 ---------------
[철수] [오전 9:00] 안녕
[나] [오전 9:01] 반가워
둘째 줄
[철수] [오후 12:30] 점심 먹자
--------------- 2026년 10월 15일 목요일 ---------------
철수 오후 1:00 대괄호 없는 형식` },

    { name: '카카오톡 - 모바일 내보내기', type: 'kakao', text: `
철수 님과 카카오톡 대화
저장한 날짜 : 2026년 10월 15일 오후 8:43

2026년 10월 14일 오전 9:00
2026년 10월 14일 오전 9:00, 철수 : 안녕
2026년 10월 14일 오전 9:01, 나 : 반가워
(10/14 19:00 ~ 10/15 23:59)
2026년 10월 14일 오전 9:02, 철수님이 나갔습니다.
2026. 10. 15. 오후 1:00, 철수 : iOS 형식
2026년 10월 15일 목요일
2026년 10월 15일 오후 1:01, 나 : :)` },

    { name: '트위터 DM - 탭 구분 형식', type: 'twitter', text: '나\t안녕\t오전 9:00\n상대방 A\t응 안녕\n나\t탭\t여러\t개' },

    { name: '트위터 DM - 타임스탬프 형식 (발화자 2명)', type: 'twitter', setup: speakersSetup(), text: `
안녕
오전 9:00
오전 9:00
반가워
여러 줄
오전 9:01
상대방 A
이름 줄로 지정
오후 1:00
나
마지막` },

    { name: '트위터 DM - 타임스탬프 형식 (발화자 3명, 상대방 B부터)', type: 'twitter', setup: speakersSetup(['상대방 B'], 2), text: `
첫째
오전 9:00
둘째
오전 9:01
셋째
오전 9:02
넷째` },

    { name: '트위터 멘션', type: 'twitter_mention', text: `
홍길동
인증됨
@hong_gd
·
3시간
첫 트윗 내용
둘째 줄
답글
12
리트윗
3
마음에 들어요
45
조회수 1.2만
김비밀
잠긴 계정
@secret_k · 10월 14일
두 번째 트윗
1.5K
이름만
@only_handle
2026년 3월 1일` },

    { name: '밴드 댓글', type: 'band_comment', text: `
철수
리더
첫 댓글 내용
둘째 줄
10월 14일 오후 3:20
답글쓰기
영희
멤버
일반
비밀 댓글: 비밀 내용
5분 전
표정짓기
민수
일반
마지막 댓글
지금 막` },

    { name: '네이버 채팅', type: 'naver', setup: speakersSetup(), text: `
철수
첫 블록은 이름부터
오후 3:19
프로필 이미지
철수
안녕하세요
오후 3:20
내가 보낸 말
오후 3:21
2026년 10월 14일
프로필 이미지
철수
두 줄
메시지` },

    { name: '네이버 댓글', type: 'naver_comment', text: `
프로필 사진
철수
작성자
첫 댓글
둘째 줄
2026.10.14. 15:20
답글쓰기
무시되는 줄
프로필 사진
영희
비밀 댓글입니다.
2026.10.14. 15:21
답글쓰기` },

    { name: '밴드 채팅', type: 'band', setup: speakersSetup(['철수']), text: `
2026.10.14 15:20 철수
안녕 15:20
상대방 A
반가워 15:21
15:22
모르는사람
무시됨
2026.10.14 15:23 영희
비밀 댓글입니다` },
];

module.exports = async ({ app, check, updateSnapshots }) => {
    const { ev } = app;
    await app.load();

    const actual = {};
    for (const c of CASES) {
        await ev(`document.querySelector('.log-tab[data-type="${c.type}"]').click(); ${c.setup || speakersSetup()}`);
        actual[c.name] = await ev(`parsePastedLines(${JSON.stringify(c.text.replace(/^\n/, '').split('\n'))})`);
    }

    if (updateSnapshots || !fs.existsSync(SNAPSHOT)) {
        fs.writeFileSync(SNAPSHOT, JSON.stringify(actual, null, 2) + '\n');
        console.log(`  스냅샷 기록: ${path.relative(process.cwd(), SNAPSHOT)}`);
    }
    const expected = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
    for (const c of CASES) {
        const a = JSON.stringify(actual[c.name]), e = JSON.stringify(expected[c.name]);
        check(`${c.name}: 스냅샷과 일치 (항목 ${actual[c.name].length}개)`, a === e, a === e ? '' : `\n    기대: ${e}\n    실제: ${a}`);
    }
    check('모든 로그 종류에 결과가 있음', CASES.every(c => actual[c.name].length > 0),
        CASES.filter(c => !actual[c.name].length).map(c => c.name).join(', '));

    // 붙여넣기 이벤트 → 화면 출력까지
    await ev(`document.querySelector('.log-tab[data-type="kakao"]').click(); ${speakersSetup()}`);
    await ev(`(() => {
        const dt = new DataTransfer();
        dt.setData('text', '[상대방 A] [오전 9:00] 붙여넣기\\n[나] [오전 9:01] 답장\\n[없는사람] [오전 9:02] 미등록');
        messageInput.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, cancelable: true }));
    })()`);
    const pasted = await ev(`[...document.querySelectorAll('#messages-container .message .msg-text')].map(e => e.textContent)`);
    check('붙여넣기: 등록된 발화자만 추가', JSON.stringify(pasted) === '["붙여넣기","답장"]', JSON.stringify(pasted));
    check('붙여넣기: 미등록 발화자 안내', (await ev(`document.getElementById('toast').textContent`)) === '미등록 발화자: 없는사람');
};
