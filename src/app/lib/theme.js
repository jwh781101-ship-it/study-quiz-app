// 화면 테마: 기본 + 5종. 선택값은 이 기기의 localStorage 에만 저장한다(계정 동기화 없음).
// 기본 테마는 추가 스타일을 전혀 불러오지 않고, 다른 테마는 /themes/<id>.css 와 글꼴만 선택했을 때 불러온다.
export const THEME_KEY = 'studyTheme';
export const THEMES = [
  { id: 'default', name: '기본', desc: '지금 쓰던 깔끔한 파랑', swatch: ['#f6f7fb', '#4c63df', '#18202f'] },
  { id: 'cute', name: '말랑 핑크', desc: '동글동글 귀여운 분홍', swatch: ['#fff1f7', '#d54f80', '#ffc6dc'], font: 'Jua' },
  { id: 'night', name: '한밤', desc: '눈이 편한 어두운 화면', swatch: ['#1d1e22', '#7f8cf5', '#e9eaf0'] },
  { id: 'pop', name: '팝아트', desc: '굵은 테두리와 노란 바탕', swatch: ['#ffe14d', '#ff3d71', '#141414'], font: 'Black+Han+Sans' },
  { id: 'notebook', name: '공책', desc: '줄 공책에 손글씨 느낌', swatch: ['#fbf6e6', '#c96f33', '#d3e2ee'], font: 'Gowun+Batang:wght@400;700&family=Gaegu:wght@400;700' },
  { id: 'sea', name: '바다', desc: '맑은 하늘색 물빛', swatch: ['#d9f3f8', '#2aa6bd', '#8fd8e6'], font: 'Gowun+Dodum' },
];
const fontUrl = font => 'https://fonts.googleapis.com/css2?family=' + font + '&display=swap';
const known = id => THEMES.some(t => t.id === id);

export function readTheme() {
  try { const id = localStorage.getItem(THEME_KEY); return known(id) ? id : 'default'; } catch { return 'default'; }
}
export function saveTheme(id) {
  try { if (id === 'default') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, id); return true; } catch { return false; }
}
function setLink(id, href) {
  let link = document.getElementById(id);
  if (!href) { if (link) link.remove(); return; }
  if (!link) { link = document.createElement('link'); link.id = id; link.rel = 'stylesheet'; document.head.appendChild(link); }
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
}
export function applyTheme(id) {
  const theme = THEMES.find(t => t.id === id) || THEMES[0];
  const root = document.documentElement;
  if (theme.id === 'default') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme.id);
  setLink('theme-css', theme.id === 'default' ? '' : '/themes/' + theme.id + '.css');
  setLink('theme-font', theme.font ? fontUrl(theme.font) : '');
}
// 첫 화면이 기본 모양으로 번쩍이지 않도록 head 에서 먼저 실행하는 짧은 스크립트(layout 에서 삽입).
export const THEME_BOOT = '(function(){try{var t=localStorage.getItem(' + JSON.stringify(THEME_KEY) + '),F=' + JSON.stringify(Object.fromEntries(THEMES.filter(x => x.id !== 'default').map(x => [x.id, x.font ? fontUrl(x.font) : '']))) + ';if(!t||!Object.prototype.hasOwnProperty.call(F,t))return;var d=document,h=d.head;d.documentElement.setAttribute("data-theme",t);var a=d.createElement("link");a.rel="stylesheet";a.id="theme-css";a.href="/themes/"+t+".css";h.appendChild(a);if(F[t]){var b=d.createElement("link");b.rel="stylesheet";b.id="theme-font";b.href=F[t];h.appendChild(b)}}catch(e){}})();';
