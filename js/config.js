// 게임/학습 밸런스 값. 코드 수정 없이 이 파일만 바꿔 조정한다.
export const VERSION = '0.1.12';

// VER 0.1은 1장만 연다. 1장 검증이 끝나면 [1,2,3,...,22]로 바꾸면 전체가 열린다.
export const OPEN_CHAPTERS = [1];

export const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

// 복습 간격 사다리. 0,1번은 당일 복습, 이후는 날짜 기준(1·3·7·14·30·60·120일)
export const LADDER = [10 * MIN, 5 * HOUR, 1 * DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 60 * DAY, 120 * DAY];
export const LONG_TERM_GAP = 6.5 * DAY; // 이만큼 쉬었다가 무힌트로 성공해야 '장기 기억 확인'
export const LINK_LADDER = [1 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 60 * DAY];

export const EXP = { read: 2, part: 3, blank: 5, cho: 10, recite: 20, hinted: 10, review: 10, linkVerse: 5, boss: 100, daily: 30 };
export const levelNeed = lv => 40 + (lv - 1) * 25; // lv → lv+1 에 필요한 경험치

// 성장 단계: 서로 다른 장을 몇 개 통과했는지로만 열린다(장 번호·순서 무관, 경험치 무관).
export const STAGES = [
  { id: 'baby',    name: '씨앗',        icon: 'sprout',      exam: 0 },
  { id: 'student', name: '새싹',        icon: 'sprout',      exam: 1 },
  { id: 'bronze',  name: '어린나무',    icon: 'sapling',     exam: 4 },
  { id: 'silver',  name: '자라는 나무', icon: 'sapling',     exam: 8 },
  { id: 'gold',    name: '큰 나무',     icon: 'mature-tree', exam: 14 },
  { id: 'king',    name: '장성한 나무', icon: 'mature-tree', exam: 22 },
];
