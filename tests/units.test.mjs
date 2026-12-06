import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const toDataURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
const units = await import(toDataURL(read('src/app/lib/units.js')));
const { unitInfo } = units;

const GRADES = ['초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3'];
const SUBJECTS = ['국어', '영어', '수학', '과학', '사회', '역사', '기술·가정', '도덕', '기타'];

test('학년·과목마다 공통 단원 칩을 6~10개 주고, 칩은 주제 입력으로 바로 쓸 수 있다', () => {
  for (const subject of SUBJECTS) {
    for (const grade of GRADES) {
      const info = unitInfo(subject, grade);
      assert.ok(Array.isArray(info.chips), `${subject}/${grade}`);
      if (subject !== '기타') {
        assert.ok(info.chips.length >= 6 && info.chips.length <= 10, `${subject}/${grade}: ${info.chips.length}개`);
      }
      assert.equal(new Set(info.chips).size, info.chips.length, `${subject}/${grade} 중복`);
      for (const chip of info.chips) {
        assert.ok(typeof chip === 'string' && chip.trim().length > 0, `${subject}/${grade} 빈 칩`);
        assert.ok(chip.length <= 80, `${subject}/${grade} 칩이 너무 김: ${chip}`);
        assert.ok(!chip.includes('\n'), `${subject}/${grade} 줄바꿈`);
      }
    }
  }
});

test('국어·영어는 출판사별 지문 대신 영역·문법 칩과 안내 문구를 준다', () => {
  const korean = unitInfo('국어', '중2');
  assert.ok(korean.chips.some(chip => chip.includes('설명문') || chip.includes('소설')));
  assert.match(korean.note, /출판사별 지문/);
  const english = unitInfo('영어', '중3');
  assert.ok(english.chips.includes('관계대명사'));
  assert.match(english.note, /문법/);
  assert.notDeepEqual(unitInfo('국어', '중1').chips, unitInfo('국어', '고1').chips);
});

test('중학교 역사 칩은 2022 개정 세계사·동아시아사·한국사 대단원을 함께 담는다', () => {
  for (const grade of ['중1', '중2', '중3']) {
    const { chips, note } = unitInfo('역사', grade);
    const joined = chips.join(' ');
    // 세계사(고대~현대)와 동아시아·중세 유럽
    assert.match(joined, /문명의 발생/, `${grade}: 문명`);
    assert.match(joined, /동아시아/, `${grade}: 동아시아`);
    assert.match(joined, /중세 유럽/, `${grade}: 서유럽 봉건·비잔티움`);
    assert.match(joined, /시민 혁명|산업 혁명/, `${grade}: 근대 혁명`);
    assert.match(joined, /제국주의/, `${grade}: 제국주의`);
    assert.match(joined, /세계 대전/, `${grade}: 세계 대전`);
    assert.match(joined, /현대 세계/, `${grade}: 현대 세계`);
    // 한국사(전 시대)
    assert.match(joined, /통일신라/, `${grade}: 고대 국가`);
    assert.match(joined, /고려/, `${grade}: 고려`);
    assert.match(joined, /조선/, `${grade}: 조선`);
    assert.match(joined, /근현대/, `${grade}: 근현대`);
    // 안내 문구도 실제 칩 내용과 일치
    assert.match(note, /세계사/, `${grade}: 안내 문구`);
    assert.match(note, /한국사/, `${grade}: 안내 문구`);
  }
  // 학교별 편제 차이를 안내한다
  assert.match(unitInfo('역사', '중2').note, /역사①|학년/);
  assert.match(unitInfo('역사', '고3').note, /동아시아 역사 기행/);
});

test('핵심 과목 칩은 2022 개정 교육과정의 대단원을 따른다', () => {
  // 중학교 과학(2022 개정): 2학년 물질의 특성·지권의 변화·별과 우주
  const science2 = unitInfo('과학', '중2').chips;
  for (const unit of ['물질의 특성', '지권의 변화', '빛과 파동', '별과 우주']) assert.ok(science2.includes(unit), `중2 과학: ${unit}`);
  assert.ok(unitInfo('과학', '중1').chips.includes('과학과 인류의 지속가능한 삶'));
  assert.ok(unitInfo('과학', '초4').chips.includes('자석의 이용'), '초4 과학은 2022 개정 단원');

  // 중학교 수학(2022 개정): 2학년 피타고라스 정리, 1학년 평면도형의 성질
  assert.ok(unitInfo('수학', '중2').chips.includes('피타고라스 정리'));
  assert.ok(unitInfo('수학', '중1').chips.includes('평면도형의 성질'));

  // 사회: 초5는 2022 개정 사회 ①(국토 여행), 고1은 통합사회1·2
  assert.ok(unitInfo('사회', '초5').chips.includes('우리나라 국토 여행'));
  assert.ok(unitInfo('사회', '고1').chips.includes('통합적 관점'));
  assert.ok(unitInfo('사회', '중2').chips.includes('시장과 가격'));

  // 고등학교 과학·역사도 2022 개정 과목 체계를 따른다
  assert.ok(unitInfo('과학', '고1').chips.includes('시스템과 상호작용'));
  assert.ok(unitInfo('과학', '고3').chips.includes('역학과 에너지'));
  assert.ok(unitInfo('역사', '고1').chips.includes('개항과 근대 국가 수립'));
  assert.ok(unitInfo('역사', '고2').chips.includes('교역망의 확대'));
});

test('학년이 맞지 않거나 과목 자료가 없어도 안내와 함께 빈 화면을 만들지 않는다', () => {
  const math = unitInfo('수학', '초1');
  assert.ok(math.chips.length > 0);
  assert.match(math.note, /직접 입력/);
  const etc = unitInfo('기타', '중2');
  assert.deepEqual(etc.chips, []);
  assert.match(etc.note, /직접 입력/);
});

test('문제 만들기 화면은 사진이 없을 때 단원 칩을 보여 주고 입력칸·출제 버튼과 연결한다', () => {
  const page = read('src/app/page.js');
  assert.match(page, /import \{ unitInfo \} from '\.\/lib\/units'/);
  assert.match(page, /const unit=unitInfo\(subject,grade\)/);
  assert.match(page, /단원·주제 빠른 선택/);
  assert.match(page, /className="row chips"/, '단원 칩은 내용 너비로 흐르도록 chips 클래스를 쓴다');
  assert.match(page, /setText\(prev=>prev\.trim\(\)===chip\?'':chip\)/);
  assert.match(page, /단원·주제로 문제 만들기/);
  assert.match(page, /text\.trim\(\)\.length<=80/);
  const server = read('src/app/api/generate/route.js');
  assert.match(server, /sourceText\.length<=80/);
  assert.match(server, /학년·과목 설정과 주제\(단원\) 문구에 맞춰/);
});

test('학년·과목·단원 칩은 사진 버튼 바로 아래, 학습 내용 입력칸 바로 위에 놓인다', () => {
  const page = read('src/app/page.js');
  const gallery = page.indexOf('갤러리 선택');
  const grade = page.indexOf('htmlFor="grade"');
  const subject = page.indexOf('htmlFor="subject"');
  const chips = page.indexOf('단원·주제 빠른 선택');
  const source = page.indexOf('htmlFor="source"');
  const settings = page.indexOf('맞춤 출제 설정');
  assert.ok(gallery > 0 && grade > gallery, '학년 선택은 사진 버튼 아래에 있어야 한다');
  assert.ok(subject > grade && chips > subject, '과목 선택 아래에 단원 칩이 와야 한다');
  assert.ok(source > chips, '단원 칩 바로 아래에 학습 내용 입력칸이 와야 한다');
  assert.ok(settings > source, '난이도·문제 수 같은 설정은 입력칸 아래에 남는다');
  assert.equal(page.split('id="grade"').length - 1, 1, '학년 선택은 한 곳에만 둔다');
  assert.equal(page.split('id="subject"').length - 1, 1, '과목 선택은 한 곳에만 둔다');
  assert.doesNotMatch(page, /setScope\('image_plus'\)/, '출제 범위를 사용자 선택과 다르게 바꾸지 않는다');
});
