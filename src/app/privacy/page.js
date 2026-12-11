import LegalLayout, { styles } from '../legal-layout';

export const metadata = {
  title: '개인정보처리방침 | AI시험도우미',
  description: 'AI시험도우미가 수집하는 개인정보 항목, 이용 목적, 보유 기간, AI 처리와 국외 이전, 이용자 권리와 회원탈퇴 방법을 안내합니다.',
};

export default function PrivacyPage() {
  return (
    <LegalLayout title="개인정보처리방침" updated="2026년 12월 11일">
      <p style={styles.p}>
        AI시험도우미(이하 “서비스”)는 이용자의 개인정보를 소중히 여기며, 「개인정보 보호법」 등 관련 법령을 지키기 위해 다음과 같이 개인정보처리방침을 공개합니다.
        이 방침은 서비스 웹사이트(https://aitestu.com)와 모바일 앱에 함께 적용됩니다.
      </p>

      <div style={styles.box}>
        <b>개인정보처리자</b><br />
        상호: 워니메이커스 (WonyMakers)<br />
        대표자: 정원희<br />
        사업자등록번호: 414-05-69130<br />
        사업자 구분: 개인사업자 · 응용 소프트웨어 개발 및 공급업<br />
        주소: 경기도 하남시 미사강변대로 270<br />
        문의: <a href="mailto:jwh781101@gmail.com" style={{ color: '#334e7d' }}>jwh781101@gmail.com</a><br />
        통신판매업 신고번호: 신고 진행 중 (발급 후 이 페이지에 표시)
      </div>
      <p style={styles.note}>
        서비스는 무료 기능과 함께 기간 이용권을 판매합니다. 통신판매업 신고가 완료되면 신고번호를 이 페이지와 이용약관에 표시하고, 결제·환불 조건은 이용약관 9조에서 안내합니다.
      </p>

      <h2 style={styles.h2}>1. 수집하는 개인정보 항목과 수집 방법</h2>
      <table style={styles.table}>
        <tbody>
          <tr>
            <th style={styles.th}>구분</th>
            <th style={styles.th}>항목</th>
            <th style={styles.th}>수집 방법</th>
          </tr>
          <tr>
            <td style={styles.td}>회원 계정</td>
            <td style={styles.td}>Google 로그인 이메일 주소 또는 직접 만든 아이디(이메일 없이 가입), 계정 식별자(사용자 ID), 아이디 계정의 비밀번호(암호화되어 인증 서비스가 관리하며 운영자는 원문을 알 수 없음), 복구용 이메일(아이디 계정에서 선택 입력)</td>
            <td style={styles.td}>이용자가 Google 로그인 또는 아이디 가입을 선택할 때</td>
          </tr>
          <tr>
            <td style={styles.td}>학습 기록</td>
            <td style={styles.td}>오답노트(문제·정답·내 답·해설), 학습 통계(시험 횟수·문제 수·정답 수·과목별 기록·학습 날짜), 학습 메이트 상태(경험치·완료 세트·꾸미기), 암기 카드, 영어 단어장, 목표일과 목표 이름, 화면 설정(선택한 캐릭터·메이트 표시 여부)</td>
            <td style={styles.td}>문제를 채점하거나 기록을 저장할 때. 회원은 계정에 동기화되고, 비회원은 기기에만 저장됩니다.</td>
          </tr>
          <tr>
            <td style={styles.td}>업로드 자료</td>
            <td style={styles.td}>이용자가 올린 학습 사진, 직접 입력한 학습 텍스트와 보충 설명</td>
            <td style={styles.td}>문제 생성·풀이·채점을 요청할 때</td>
          </tr>
          <tr>
            <td style={styles.td}>비회원 사용량</td>
            <td style={styles.td}>IP 주소, 날짜별 AI 요청 횟수</td>
            <td style={styles.td}>비회원이 AI 기능을 이용할 때 자동으로 기록</td>
          </tr>
          <tr>
            <td style={styles.td}>보호자 동의 기록</td>
            <td style={styles.td}>만 14세 미만 여부, 보호자 동의 시점, 동의한 약관·개인정보처리방침 버전</td>
            <td style={styles.td}>가입 또는 결제 화면에서 동의 확인란을 거칠 때</td>
          </tr>
          <tr>
            <td style={styles.td}>구매·이용권 기록</td>
            <td style={styles.td}>구매한 상품, 결제 플랫폼, 구매 영수증(구매 토큰·주문 번호), 결제 금액, 이용권 기간과 남은 크레딧</td>
            <td style={styles.td}>이용권을 구매하거나 환불·회수 처리될 때</td>
          </tr>
          <tr>
            <td style={styles.td}>서비스 이용 과정에서 자동 생성되는 정보</td>
            <td style={styles.td}>접속 기록, 브라우저·기기 정보, 오류 로그, 쿠키 및 브라우저 로컬 저장소 값</td>
            <td style={styles.td}>서비스 접속과 이용 과정에서 자동 수집</td>
          </tr>
        </tbody>
      </table>
      <p style={styles.p}>
        서비스는 주민등록번호, 여권번호, 운전면허번호, 계좌번호, 신용카드 정보, 건강정보 등 민감한 정보를 요구하지 않습니다.
        학습 사진에 이름·연락처·주민등록번호 등 개인정보가 담겨 있다면 가린 뒤 올려 주세요.
      </p>

      <h2 style={styles.h2}>2. 개인정보의 이용 목적</h2>
      <ul style={styles.ul}>
        <li style={styles.li}>회원 식별과 로그인, 계정 관리 및 기기 간 학습 기록 동기화</li>
        <li style={styles.li}>학습 사진과 텍스트를 읽어 문제 생성, 풀이, 채점, 해설 제공</li>
        <li style={styles.li}>오답노트·학습 통계·암기 카드·영어 단어장·학습 메이트·목표일 기능 제공</li>
        <li style={styles.li}>비회원 포함 AI 사용량 한도 확인과 서비스 오남용 방지</li>
        <li style={styles.li}>이용권 판매·이용 기간과 크레딧 관리, 환불·회수 처리, 보호자 동의 확인</li>
        <li style={styles.li}>오류 확인, 서비스 품질 개선, 보안 유지</li>
        <li style={styles.li}>법령상 의무 이행과 분쟁 대응</li>
      </ul>

      <h2 style={styles.h2}>3. 개인정보의 보유 및 이용 기간, 파기</h2>
      <p style={styles.p}>
        서비스는 개인정보를 수집한 목적을 달성할 때까지 보관하며, 목적이 달성되거나 이용자가 삭제를 요청하면 지체 없이 파기합니다.
      </p>
      <ul style={styles.ul}>
        <li style={styles.li}><b>회원 계정과 학습 기록:</b> 회원탈퇴 시 즉시 삭제합니다. 앱의 <b>나의 학습 설정 → 회원탈퇴(계정 및 기록 삭제)</b>에서 탈퇴하면 계정, 서버에 저장된 학습 기록, 프로필 정보가 바로 삭제되며 되돌릴 수 없습니다.</li>
        <li style={styles.li}><b>업로드한 사진과 텍스트:</b> AI 처리 요청에만 사용하며 서비스 데이터베이스에 저장하지 않습니다. 처리가 끝나면 요청과 함께 사라지지만, AI 사업자와 호스팅 사업자의 로그·보관 정책은 아래 5항과 각 사업자 정책을 따릅니다.</li>
        <li style={styles.li}><b>AI 처리 결과(백그라운드 작업):</b> 화면을 떠나도 결과를 복원할 수 있도록 문제·풀이·채점 결과를 작업 번호와 함께 서버에 임시 보관합니다. 완료·실패한 작업은 2일, 끝나지 않은 작업은 1일이 지나면 삭제하며, 업로드한 사진과 입력 텍스트 원본은 저장하지 않습니다.</li>
        <li style={styles.li}><b>비회원 사용량 기록:</b> 일별 한도 확인에만 사용하며, 한도 확인에 필요하지 않게 된 뒤 삭제합니다.</li>
        <li style={styles.li}><b>구매·이용권 기록:</b> 계약·청약철회·대금결제·공급 기록은 「전자상거래 등에서의 소비자보호에 관한 법률」에 따라 5년간 보관한 뒤 파기합니다. 그 밖의 이용권 잔액·기간 정보는 회원탈퇴 또는 이용 기간 종료 후 삭제합니다.</li>
        <li style={styles.li}><b>보호자 동의 기록:</b> 아동의 개인정보 처리와 관련한 분쟁 대응을 위해 회원탈퇴 시까지 보관하며, 탈퇴하면 함께 삭제합니다.</li>
        <li style={styles.li}><b>부모 리포트 링크:</b> 리포트는 학생이 만든 추측 불가능한 링크로만 열람되며, 링크에는 sha256 해시만 저장합니다. 학생이 링크를 폐기하거나 새 링크를 만들면 이전 링크로는 열 수 없고, 링크는 발급일로부터 180일 뒤 만료됩니다.</li>
        <li style={styles.li}><b>기기 내 기록:</b> 브라우저 로컬 저장소에 있는 오답노트·통계·메이트·목표일은 이용자가 앱에서 삭제하거나 브라우저 데이터를 지우면 함께 삭제됩니다.</li>
      </ul>
      <p style={styles.p}>
        전자적 파일은 복구할 수 없는 방법으로 삭제하고, 종이 문서는 분쇄하거나 소각합니다.
      </p>

      <h2 style={styles.h2}>4. 개인정보의 제3자 제공</h2>
      <p style={styles.p}>
        서비스는 이용자의 개인정보를 원칙적으로 제3자에게 제공하지 않습니다. 다음의 경우에는 예외로 합니다.
      </p>
      <ul style={styles.ul}>
        <li style={styles.li}>이용자가 사전에 동의한 경우</li>
        <li style={styles.li}>법령에 따라 제공이 요구되는 경우</li>
      </ul>

      <h2 style={styles.h2}>5. 개인정보 처리의 위탁과 국외 이전</h2>
      <p style={styles.p}>
        서비스는 원활한 기능 제공을 위해 아래 사업자에게 개인정보 처리를 위탁하거나 국외로 이전합니다. 이전은 서비스 이용 시 정보통신망을 통해 이루어지며, 이전받는 사업자는 위탁 목적 범위에서만 정보를 처리합니다.
      </p>
      <table style={styles.table}>
        <tbody>
          <tr>
            <th style={styles.th}>이전받는 자(국가)</th>
            <th style={styles.th}>이전 항목</th>
            <th style={styles.th}>이전 목적</th>
            <th style={styles.th}>보유 기간</th>
          </tr>
          <tr>
            <td style={styles.td}>Supabase, Inc. (미국)</td>
            <td style={styles.td}>계정 이메일·식별자, 학습 기록, 비회원 IP와 사용량</td>
            <td style={styles.td}>로그인 인증, 학습 기록 저장·동기화, 사용량 관리</td>
            <td style={styles.td}>회원탈퇴 또는 삭제 요청 시까지</td>
          </tr>
          <tr>
            <td style={styles.td}>Vercel Inc. (미국)</td>
            <td style={styles.td}>접속 기록, 요청 정보, 기기·브라우저 정보</td>
            <td style={styles.td}>웹사이트·앱 서버 운영과 보안</td>
            <td style={styles.td}>사업자 정책에 따른 보관 기간</td>
          </tr>
          <tr>
            <td style={styles.td}>Anthropic, PBC (미국)</td>
            <td style={styles.td}>학습 사진, 입력 텍스트, 문제·답안</td>
            <td style={styles.td}>AI 문제 생성·검수·풀이·채점의 대체 처리 (Claude)</td>
            <td style={styles.td}>사업자 정책에 따른 보관 기간</td>
          </tr>
          <tr>
            <td style={styles.td}>Google LLC (미국)</td>
            <td style={styles.td}>학습 사진, 입력 텍스트, 문제·답안 / 구매 상품·영수증·결제 정보</td>
            <td style={styles.td}>AI 문제 생성·검수·풀이·사진 채점 (Gemini), Google 로그인 인증, Google Play 인앱 결제 처리</td>
            <td style={styles.td}>사업자 정책에 따른 보관 기간</td>
          </tr>
        </tbody>
      </table>
      <p style={styles.note}>
        각 사업자의 개인정보 처리방침은 Anthropic(https://www.anthropic.com/legal/privacy), Google(https://policies.google.com/privacy), Supabase(https://supabase.com/privacy), Vercel(https://vercel.com/legal/privacy-policy)에서 확인할 수 있습니다.
        AI 사업자의 자료 보관과 학습 이용 여부는 각 사업자의 약관과 개인정보 처리방침을 따르므로, 이름·연락처 등 민감한 정보는 가리거나 올리지 마세요.
      </p>

      <h2 style={styles.h2}>6. 이용자와 법정대리인의 권리 및 행사 방법</h2>
      <p style={styles.p}>
        이용자는 언제든지 자신의 개인정보를 조회·정정·삭제하거나 처리 정지를 요청할 수 있습니다.
      </p>
      <ul style={styles.ul}>
        <li style={styles.li}><b>앱 내 탈퇴:</b> 로그인 후 <b>나의 학습 설정 → 회원탈퇴(계정 및 기록 삭제)</b>를 누르면 확인 절차를 거쳐 계정과 학습 기록이 즉시 삭제됩니다.</li>
        <li style={styles.li}><b>웹에서 탈퇴:</b> <a href="/account/delete" style={{ color: '#334e7d' }}>https://www.aitestu.com/account/delete</a>에서 안내에 따라 삭제하거나, 로그인할 수 없을 때는 위 문의 메일로 삭제를 요청할 수 있습니다.</li>
        <li style={styles.li}><b>이메일 요청:</b> <a href="mailto:jwh781101@gmail.com" style={{ color: '#334e7d' }}>jwh781101@gmail.com</a>으로 요청하면 본인 확인 후 지체 없이 처리합니다.</li>
        <li style={styles.li}><b>기기 내 기록 삭제:</b> 오답보관함 전체삭제, 학습 통계 초기화, 브라우저 저장 데이터 삭제로 기기에 저장된 기록을 지울 수 있습니다.</li>
      </ul>
      <p style={styles.p}>
        만 14세 미만 아동이 서비스를 이용하려면 법정대리인의 동의가 필요합니다. 가입 화면에서 만 14세 미만임을 밝히면 보호자 동의 확인란을 거쳐야 하고, 동의 시점과 약관 버전을 기록합니다. 동의 없이 가입한 사실이 확인되면 해당 계정과 개인정보를 지체 없이 파기하며, 법정대리인은 아동의 개인정보 열람·정정·삭제와 동의 철회를 요청할 수 있습니다.
      </p>

      <h2 style={styles.h2}>7. 개인정보의 안전성 확보 조치</h2>
      <ul style={styles.ul}>
        <li style={styles.li}>모든 통신 구간을 HTTPS로 암호화합니다.</li>
        <li style={styles.li}>서버의 관리자 키는 외부에 노출하지 않고 서버에서만 사용합니다.</li>
        <li style={styles.li}>학습 기록 테이블에는 본인만 접근할 수 있는 행 수준 보안(RLS) 정책을 적용합니다.</li>
        <li style={styles.li}>개인정보 처리 인원을 최소화하고 접근 권한을 제한합니다.</li>
      </ul>

      <h2 style={styles.h2}>8. 쿠키와 브라우저 저장소</h2>
      <p style={styles.p}>
        서비스는 로그인 유지와 학습 기록 저장을 위해 쿠키와 브라우저 로컬 저장소를 사용합니다. 로컬 저장소에는 오답노트, 학습 통계, 암기 카드, 영어 단어장, 학습 메이트 상태, 목표일, 선택한 캐릭터, 진행 중인 AI 작업 번호(결과 복원용)가 저장되며 서버로 자동 전송되지 않습니다(로그인 시 동기화하는 학습 기록 제외). 브라우저 설정에서 쿠키와 저장 데이터를 삭제할 수 있으나, 이 경우 로그인이 풀리고 기기에 저장된 학습 기록이 사라질 수 있습니다.
      </p>

      <h2 style={styles.h2}>9. AI 처리와 결과의 한계</h2>
      <p style={styles.p}>
        문제 생성, 풀이, 채점, 사진 판독은 AI가 수행하며, 사진과 텍스트는 결과 생성을 위해 국외 AI 사업자에게 전송됩니다. AI 결과에는 사실·계산·판독 오류가 있을 수 있으므로 중요한 학습 내용은 교재나 선생님과 다시 확인해 주세요. 서비스는 AI 결과를 참고 자료로 제공하며, 성적이나 평가 결과를 보장하지 않습니다.
      </p>

      <h2 style={styles.h2}>10. 개인정보처리방침의 변경</h2>
      <p style={styles.p}>
        이 방침이 변경되면 시행일 최소 7일 전에 서비스 화면에서 알립니다. 이용자 권리에 중대한 변경이 있으면 최소 30일 전에 알립니다. 변경된 방침은 시행일부터 적용됩니다.
      </p>

      <h2 style={styles.h2}>11. 문의처</h2>
      <p style={styles.p}>
        개인정보 관련 문의, 열람·정정·삭제 요청, 불만 처리는 아래로 연락해 주세요.
      </p>
      <ul style={styles.ul}>
        <li style={styles.li}>개인정보처리자: 워니메이커스 · 대표 정원희</li>
        <li style={styles.li}>사업자등록번호: 414-05-69130</li>
        <li style={styles.li}>주소: 경기도 하남시 미사강변대로 270</li>
        <li style={styles.li}>이메일: <a href="mailto:jwh781101@gmail.com" style={{ color: '#334e7d' }}>jwh781101@gmail.com</a></li>
      </ul>
      <p style={styles.p}>
        개인정보 침해에 대한 신고나 상담이 필요하면 개인정보침해신고센터(국번 없이 118, privacy.kisa.or.kr) 또는 대검찰청 사이버수사과(국번 없이 1301)에 문의할 수 있습니다.
      </p>
    </LegalLayout>
  );
}
