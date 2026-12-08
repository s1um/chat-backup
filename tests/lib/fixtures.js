// 테스트용 가짜 데이터 (실제 대화 파일은 절대 넣지 않음)
const fs = require('fs');
const path = require('path');

const msg = (id, senderId, recipientId, text, createdAt, extra = {}) => ({
    messageCreate: { recipientId, reactions: [], urls: [], text, mediaUrls: [], senderId, id, createdAt, editHistory: [], ...extra },
});
const conv = (conversationId, messages) => ({ dmConversation: { conversationId, messages } });
const wrap = items => 'window.YTD.direct_messages.part0 = ' + JSON.stringify(items, null, 2);

// 대화 3개(나와의 대화 포함), 첫 대화는 실제 파일처럼 두 덩어리로 쪼개지고 최신순으로 저장됨
const multiDm = wrap([
    conv('100-200', [
        msg('5', '100', '200', '<b>xss</b> &lt;태그&gt; A&amp;B', '2026-03-02T15:30:00.000Z'),
        msg('4', '200', '100', '링크 https://t.co/aaa 봐봐', '2026-03-02T14:30:00.000Z',
            { urls: [{ url: 'https://t.co/aaa', expanded: 'https://example.com/page', display: 'example.com/page' }] }),
    ]),
    conv('100-200', [
        msg('3', '200', '100', 'https://t.co/img', '2026-03-01T10:00:00.000Z',
            { mediaUrls: ['https://ton.twitter.com/dm/1/2/x.jpg'], urls: [{ url: 'https://t.co/img', expanded: 'https://twitter.com/messages/media/3', display: 'pic' }] }),
        msg('2', '100', '200', '영상이야 https://t.co/vid', '2026-03-01T09:00:00.000Z',
            { mediaUrls: ['https://video.twimg.com/dm_video/1/x.mp4'], urls: [{ url: 'https://t.co/vid', expanded: 'https://twitter.com/messages/media/2', display: 'v' }] }),
        msg('1', '200', '100', '첫 메시지\n둘째 줄', '2026-03-01T08:00:00.000Z'),
    ]),
    conv('100-300', [msg('6', '300', '100', '다른 사람', '2026-01-01T00:00:00.000Z')]),
    conv('100-100', [msg('7', '100', '100', '나에게 메모', '2025-01-01T00:00:00.000Z')]),
]);

// 대화가 하나뿐이라 내 ID를 판별할 수 없는 파일
const singleDm = wrap([conv('100-200', [
    msg('2', '200', '100', '둘', '2026-03-01T09:00:00.000Z'),
    msg('1', '100', '200', '하나', '2026-03-01T08:00:00.000Z'),
])]);

// 대용량: 2,500개 메시지가 1,000개 단위로 쪼개진 대화 1개 + 짧은 대화 20개
function bigDm() {
    const all = [];
    for (let i = 0; i < 2500; i++) {
        const mine = i % 3 === 0;
        const [s, r] = mine ? ['100', '200'] : ['200', '100'];
        const at = new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString();
        all.push(i % 50 === 0
            ? msg('9' + i, s, r, 'https://t.co/m' + i, at,
                { mediaUrls: ['https://ton.twitter.com/dm/1/2/x.jpg'], urls: [{ url: 'https://t.co/m' + i, expanded: 'https://twitter.com/messages/media/' + i, display: 'pic' }] })
            : msg('9' + i, s, r, '메시지 ' + i, at));
    }
    all.reverse();
    const items = [];
    for (let i = 0; i < all.length; i += 1000) items.push(conv('100-200', all.slice(i, i + 1000)));
    for (let k = 0; k < 20; k++) items.push(conv('100-' + (300 + k), [msg('8' + k, '100', String(300 + k), '안녕 ' + k, '2025-01-01T00:00:00.000Z')]));
    return wrap(items);
}

const kakaoTxt = [
    '철수 님과 카카오톡 대화',
    '저장한 날짜 : 2026-10-14 10:00:00',
    '',
    '--------------- 2026년 10월 14일 수요일 ---------------',
    '[철수] [오전 9:00] 안녕',
    '[영희] [오전 9:01] 반가워',
    '둘째 줄',
    '',
].join('\n');

// 모바일 내보내기 형식 (BOM + CRLF, 본문에 시간처럼 보이는 줄 포함)
const kakaoMobileTxt = '﻿' + [
    '철수 님과 카카오톡 대화',
    '저장한 날짜 : 2026년 10월 15일 오후 8:43',
    '',
    '',
    '2026년 10월 14일 오전 9:00',
    '2026년 10월 14일 오전 9:00, 철수 : 안녕',
    '2026년 10월 14일 오전 9:01, 영희 : 반가워',
    '(10/14 19:00 ~ 10/15 23:59)',
    '',
    '2026년 10월 15일 오후 1:00',
    '2026년 10월 15일 오후 1:00, 철수 : :)',
    '',
].join('\r\n');

// 임시 폴더에 픽스처 파일을 쓰고 경로를 돌려줌
function writeFixtures(dir) {
    const files = {
        multi: ['multi.js', multiDm],
        single: ['single.js', singleDm],
        big: ['big.js', bigDm()],
        bad: ['bad.js', 'alert(1); window.x = [1]'],
        group: ['group.js', 'window.YTD.direct_messages_group.part0 = []'],
        kakao: ['kakao.txt', kakaoTxt],
        kakaoMobile: ['kakao-mobile.txt', kakaoMobileTxt],
    };
    const paths = {};
    for (const [key, [name, content]] of Object.entries(files)) {
        paths[key] = path.join(dir, name);
        fs.writeFileSync(paths[key], content);
    }
    return paths;
}

module.exports = { writeFixtures };
