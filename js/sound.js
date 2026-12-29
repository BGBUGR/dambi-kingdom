// 말씀 듣기: 기기에 들어 있는 한국어 음성을 사용한다. 효과음·배경음악은 넣지 않는다.
export const canSpeak = () => 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
let token = 0, keep;
export function speak(texts, rate = .9, onState = () => {}) {
  stop(); const list = [].concat(texts); let i = 0; const me = ++token;
  const voice = speechSynthesis.getVoices().find(v => v.lang?.replace('_', '-').startsWith('ko'));
  const go = () => {
    if (me !== token) return; if (i >= list.length) return onState(-1);
    const u = new SpeechSynthesisUtterance(list[i]); u.lang = 'ko-KR'; u.rate = rate; if (voice) u.voice = voice;
    onState(i); u.onend = () => { i++; go(); }; u.onerror = () => { if (me === token) onState(-1); }; speechSynthesis.speak(u); keep = u;
  }; go();
}
export function stop() { token++; keep = null; try { speechSynthesis.cancel(); } catch { /* 미지원 */ } }
