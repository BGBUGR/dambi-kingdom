# 담비의 왕국 VER 0.1.13
요한계시록(개역한글) 암기 육성 게임. 설치할 프로그램이나 외부 라이브러리 없이 브라우저만으로 동작하는 PWA입니다.

- 바로 하기: https://bgbugr.github.io/dambi-kingdom/
- 실행(개발용): 이 폴더에서 `python3 -m http.server 8080` → `http://localhost:8080`
- 검사: `npm test`(엔진) / `node tests/e2e.mjs`(브라우저, Playwright 필요)
- 휴대폰 설치: HTTPS 주소에 폴더 전체를 올린 뒤
  - 아이폰: Safari → 공유 → 홈 화면에 추가
  - 안드로이드: Chrome → 메뉴 → 홈 화면에 추가/앱 설치
- 파일을 고쳐 다시 올릴 때는 `sw.js`의 `V` 값을 바꿔야 새 버전이 내려받아집니다.
- '한 절씩' 자동 학습에 다른 장 열기(범위 학습·시험은 이미 22장 전체): `js/config.js`의 `OPEN_CHAPTERS`
- 캐릭터·배경 교체: `assets/config.js`

자세한 내용은 `docs/design.md`를 보세요.

본문: 성경전서 개역한글판(대한성서공회, 1961). 글꼴: 주아, 고운돋움(SIL OFL, `assets/fonts/OFL-*.txt`).
