// 이메일이 없는 학생·일반 사용자를 위한 '아이디 + 비밀번호' 로그인 규칙.
// 아이디는 서버 인증(Supabase)의 이메일 칸에 `아이디@<ID_EMAIL_DOMAIN>` 형태로 저장한다.
// 이 주소로는 메일을 보내지 않으며, 실제 이메일 계정(구글 등)과 겹치지 않는 예약 도메인을 쓴다.
// 브라우저와 서버가 같은 규칙을 쓰도록 의존성 없는 순수 함수로만 둔다.
export const ID_EMAIL_DOMAIN = 'id.aistudy.invalid';
export const USERNAME_MIN = 4;
export const USERNAME_MAX = 20;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export function normalizeUsername(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

// 문제가 있으면 안내 문구를, 없으면 빈 문자열을 돌려준다.
export function checkUsername(value) {
  const name = normalizeUsername(value);
  if (name.length < USERNAME_MIN || name.length > USERNAME_MAX) return '아이디는 ' + USERNAME_MIN + '~' + USERNAME_MAX + '자로 만들어 주세요.';
  if (!/^[a-z0-9_]+$/.test(name)) return '아이디는 영문 소문자, 숫자, 밑줄(_)만 쓸 수 있어요.';
  if (!/[a-z0-9]/.test(name)) return '아이디에는 영문이나 숫자가 하나는 있어야 해요.';
  return '';
}

export function checkPassword(value, username = '') {
  const password = typeof value === 'string' ? value : '';
  if (password.length < PASSWORD_MIN) return '비밀번호는 ' + PASSWORD_MIN + '자 이상으로 만들어 주세요.';
  if (password.length > PASSWORD_MAX) return '비밀번호는 ' + PASSWORD_MAX + '자 이하로 만들어 주세요.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return '비밀번호에는 영문과 숫자를 함께 넣어 주세요.';
  if (normalizeUsername(username) && password.toLowerCase() === normalizeUsername(username)) return '비밀번호를 아이디와 다르게 만들어 주세요.';
  return '';
}

export function usernameToEmail(value) {
  return normalizeUsername(value) + '@' + ID_EMAIL_DOMAIN;
}

export function isIdAccountEmail(email) {
  return typeof email === 'string' && email.toLowerCase().endsWith('@' + ID_EMAIL_DOMAIN);
}

// 이메일로 만든 계정(구글 로그인 포함)도 같은 로그인 폼에서 들어올 수 있게 한다.
export function looksLikeEmail(value) {
  return typeof value === 'string' && value.includes('@');
}

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function checkEmail(value) {
  const email = normalizeEmail(value);
  if (!email) return '이메일 주소를 입력해 주세요.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '이메일 주소를 다시 확인해 주세요.';
  return '';
}

// 설정 화면에 보여 줄 계정 이름: 아이디 계정은 아이디, 그 외는 이메일.
export function accountLabel(user) {
  if (!user) return '';
  const email = user.email || '';
  if (isIdAccountEmail(email)) return '아이디 ' + email.slice(0, email.length - ID_EMAIL_DOMAIN.length - 1);
  return email || '로그인됨';
}
