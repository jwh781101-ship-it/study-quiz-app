import './base.css';
import './student.css';
import { THEME_BOOT } from './lib/theme';
import ServiceWorkerRegister from './ServiceWorkerRegister';

export const metadata = {
  title: 'AI시험도우미',
  description: '사진으로 만드는 나만의 학습 문제. 공부할수록 성장하는 학습 메이트와 함께해요.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/quiz-favicon.png', apple: '/quiz-apple.png' },
  appleWebApp: { capable: true, title: 'AI시험도우미', statusBarStyle: 'default' },
};

// iOS 홈 화면 앱은 화면 전체에 페이지를 그린다. 상단 상태바 자리는 CSS(safe-area-inset-top)로 우리가 채우고,
// themeColor 는 헤더와 같은 흰색으로 두어 상태바·스플래시에 다른 색(크림색)이 비치지 않게 한다.
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };

export default function RootLayout({ children }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} /></head>
      <body style={{ margin: 0, padding: 0 }}><div className="statusbar-fill" aria-hidden="true" />{children}<ServiceWorkerRegister /></body>
    </html>
  );
}
