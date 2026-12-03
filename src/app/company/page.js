import CompanyLanding from './CompanyLanding';

export const metadata = {
  title: '워니메이커스 | 소프트웨어 제품 스튜디오',
  description:
    '워니메이커스(WonyMakers)는 AI 기반 SaaS를 직접 기획·개발·운영하는 소프트웨어 스튜디오입니다. 홈페이지 구축, 노조 운영시스템, 업무 자동화 툴, AI 웹·모바일 앱을 제품 수준의 엔지니어링으로 만듭니다.',
  keywords: [
    '워니메이커스',
    'WonyMakers',
    '소프트웨어 개발',
    'SaaS 개발',
    '홈페이지 구축',
    '노조 운영시스템',
    '업무 자동화',
    'AI 앱 개발',
    'Next.js',
    'Google Apps Script',
  ],
  alternates: { canonical: 'https://www.aitestu.com/company' },
  openGraph: {
    type: 'website',
    siteName: '워니메이커스',
    title: '워니메이커스 | 반복되는 업무를 제품으로',
    description:
      'AI 기반 SaaS를 직접 만들어 운영하는 소프트웨어 스튜디오. 자체 제품에서 검증한 엔지니어링으로 홈페이지·운영 시스템·자동화·AI 앱을 만듭니다.',
    url: 'https://www.aitestu.com/company',
    locale: 'ko_KR',
  },
  robots: { index: true, follow: true },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: '워니메이커스',
  alternateName: 'WonyMakers',
  legalName: '워니메이커스',
  url: 'https://www.aitestu.com/company',
  email: 'hello@aitestu.com',
  taxID: '414-05-69130',
  foundingDate: '2026-12-01',
  founder: { '@type': 'Person', name: '정원희' },
  description:
    'AI 기반 SaaS를 직접 기획·개발·운영하는 소프트웨어 제품 스튜디오. 홈페이지 구축, 노조 운영시스템, 업무 자동화 툴, AI 웹·모바일 앱 개발.',
  address: {
    '@type': 'PostalAddress',
    streetAddress: '미사강변대로 270',
    addressLocality: '하남시',
    addressRegion: '경기도',
    addressCountry: 'KR',
  },
  makesOffer: [
    { '@type': 'Offer', itemOffered: { '@type': 'Service', name: '홈페이지 구축' } },
    { '@type': 'Offer', itemOffered: { '@type': 'Service', name: '노조 운영시스템 구축' } },
    { '@type': 'Offer', itemOffered: { '@type': 'Service', name: '업무자동화 툴 개발' } },
    { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'AI·웹/모바일 앱 개발' } },
  ],
};

export default function CompanyPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <CompanyLanding />
    </>
  );
}
