// ★ 디자인 교체 지점 ★ 학습 코드는 이 파일의 이름만 사용한다. (원본: Dambi_Kingdom_Retro_Assets)
// 캐릭터는 확정된 정면 이미지를 그대로 쓰고, 살짝 숨쉬고 뛰는 움직임은 css/style.css에서 준다.
export const CHARACTER = { render: stage => `<img class="dambi" src="assets/character/${stage}.webp" alt="담비" width="448" height="500" draggable="false">` };
const bg = n => `assets/bg/${n}.webp`;
export const BACKGROUND = {
  baby: bg('01-seed-cottage'), student: bg('02-sprout-village'), bronze: bg('03-sapling-academy'),
  silver: bg('04-growing-library'), gold: bg('05-great-palace-garden'), king: bg('06-mature-throne-hall'),
};
export const icon = n => `<img class="ic" src="assets/ui/${n}.webp" alt="" draggable="false">`;
