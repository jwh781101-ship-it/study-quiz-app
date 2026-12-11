import LegalLayout, { styles } from '../../legal-layout';
import DeleteAccountPanel from './DeleteAccountPanel';

export const metadata = {
  title: '계정 및 데이터 삭제 | AI시험도우미',
  description: 'AI시험도우미 계정과 학습 기록을 삭제하는 방법(앱·웹·메일 요청)과 삭제되는 데이터 항목을 안내합니다.',
};

export default function AccountDeletePage() {
  return (
    <LegalLayout title="계정 및 데이터 삭제" updated="2026년 12월 11일">
      <p style={styles.p}>
        AI시험도우미(운영: 워니메이커스) 계정과 저장된 학습 기록을 지우는 방법을 안내합니다.
        앱을 설치하지 않았거나 로그인할 수 없어도 아래 방법으로 삭제를 요청할 수 있습니다.
      </p>

      <DeleteAccountPanel />

      <h2 style={styles.h2}>1. 앱에서 삭제하기</h2>
      <ul style={styles.ul}>
        <li style={styles.li}>AI시험도우미 앱을 열고 <b>나의 공부 설정</b>으로 들어갑니다.</li>
        <li style={styles.li}><b>회원탈퇴(계정 및 기록 삭제)</b>를 누르고 확인 절차를 마칩니다.</li>
        <li style={styles.li}>확인을 마치면 계정과 서버에 저장된 학습 기록이 즉시 삭제되며 되돌릴 수 없습니다.</li>
      </ul>

      <h2 style={styles.h2}>2. 웹에서 삭제하기</h2>
      <ul style={styles.ul}>
        <li style={styles.li}>웹 브라우저에서 <a href="/" style={{ color: '#334e7d' }}>https://www.aitestu.com</a>에 로그인합니다.</li>
        <li style={styles.li}>이 페이지(https://www.aitestu.com/account/delete)로 돌아오면 로그인된 계정이 표시되고 삭제 버튼이 나타납니다.</li>
        <li style={styles.li}>동의 확인란을 체크하고 <b>계정과 학습 기록 삭제</b>를 누르면 즉시 삭제됩니다.</li>
      </ul>

      <h2 style={styles.h2}>3. 메일로 삭제 요청하기</h2>
      <p style={styles.p}>
        앱에 로그인할 수 없거나 아이디·비밀번호를 잊었다면, 가입에 사용한 아이디 또는 구글 이메일 주소와 함께 “계정 및 데이터 삭제 요청”을 적어{' '}
        <a href="mailto:jwh781101@gmail.com" style={{ color: '#334e7d' }}>jwh781101@gmail.com</a>으로 보내 주세요.
        본인 확인 후 <b>7일 이내</b>에 계정과 학습 기록을 삭제하고 처리 결과를 회신합니다.
      </p>

      <h2 style={styles.h2}>4. 삭제되는 데이터</h2>
      <table style={styles.table}>
        <tbody>
          <tr>
            <th style={styles.th}>구분</th>
            <th style={styles.th}>항목</th>
            <th style={styles.th}>처리</th>
          </tr>
          <tr>
            <td style={styles.td}>계정 정보</td>
            <td style={styles.td}>계정 식별자, Google 로그인 이메일 또는 아이디, 비밀번호(암호화된 값), 프로필 정보</td>
            <td style={styles.td}>즉시 삭제</td>
          </tr>
          <tr>
            <td style={styles.td}>학습 기록(서버 동기화)</td>
            <td style={styles.td}>오답노트, 학습 통계, 학습 메이트 상태, 암기 카드, 영어 단어장, 목표일과 목표 이름, 화면 설정</td>
            <td style={styles.td}>즉시 삭제</td>
          </tr>
          <tr>
            <td style={styles.td}>기기 내 기록</td>
            <td style={styles.td}>브라우저·앱에 저장된 오답노트·통계·메이트·카드·단어장·목표일</td>
            <td style={styles.td}>웹에서 삭제하면 함께 지워지고, 앱에서 삭제하는 경우 앱이 기기 기록도 지웁니다. 브라우저 데이터를 직접 지워도 됩니다.</td>
          </tr>
          <tr>
            <td style={styles.td}>AI 처리 결과(임시)</td>
            <td style={styles.td}>문제·풀이·채점 결과와 작업 번호</td>
            <td style={styles.td}>완료·실패한 작업은 2일, 끝나지 않은 작업은 1일 뒤 자동 삭제(업로드한 사진·입력 원문은 저장하지 않음)</td>
          </tr>
          <tr>
            <td style={styles.td}>비회원 사용량 기록</td>
            <td style={styles.td}>IP 주소, 날짜별 AI 요청 횟수</td>
            <td style={styles.td}>일별 한도 확인에만 쓰고, 필요 없게 된 뒤 삭제</td>
          </tr>
        </tbody>
      </table>

      <h2 style={styles.h2}>5. 삭제 후 남는 것</h2>
      <p style={styles.p}>
        서비스는 유료 결제를 받지 않으므로 결제·정산 정보를 보관하지 않습니다.
        법령에 따라 따로 보관해야 하는 개인정보도 없습니다.
        이미 삭제된 계정의 학습 기록은 다시 복구할 수 없으며, 같은 아이디로 다시 가입하면 새 계정으로 시작합니다.
      </p>

      <h2 style={styles.h2}>6. 문의</h2>
      <p style={styles.p}>
        삭제 진행 상황이나 개인정보 처리에 대한 문의는 <a href="mailto:jwh781101@gmail.com" style={{ color: '#334e7d' }}>jwh781101@gmail.com</a>으로 보내 주세요.
        자세한 개인정보 처리 기준은 <a href="/privacy" style={{ color: '#334e7d' }}>개인정보처리방침</a>에서 확인할 수 있습니다.
      </p>
    </LegalLayout>
  );
}
