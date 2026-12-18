/* 도로사업 환경평가 대상 판단 (질문을 따라가는 방식)
 * 근거: 환경영향평가법, 시행령 별표 2 · 3 · 4, 도로법, 국토계획법 (법제처 현행 원문 기준)
 * 순서: 사업시행자 → (시행자에 맞는) 도로 종류 → 사업 내용 · 길이 → 비고 4 · 9 → 환경영향평가 → 소규모 → 조례 → 결과(협의 시기 · 전략)
 * 소규모 환경영향평가는 '소규모 판정' 탭에서 본다: 도면(소규모 판정 도구 index.html) 또는 면적 입력(road-small.js). */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n3 = x => Number((+x || 0).toFixed(3)).toLocaleString('ko-KR', { maximumFractionDigits: 3 });
  const n0 = x => Math.round(+x || 0).toLocaleString('ko-KR');
  const n2 = x => (+x || 0).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = v => { const x = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(x) ? x : 0; };

  const A = {};          // 답
  const SM = {};         // 소규모 면적 입력값 (마법사와 소규모 판정 탭이 같이 씀)
  let lastCad = null;    // 도면 판정 도구에서 받은 마지막 결과
  let tab = 'road', smMode = 'cad';
  let hist = [];         // 지나온 질문
  let cur = 'who';
  const PH = ['사업시행자', '도로 · 규모', '환경영향평가', '소규모 · 조례', '결과'];

  // ------------------------------------------------------------ 시행자 · 도로
  const WHO = {
    mgr: ['도로관리청이 직접 시행', '국토교통부(지방국토관리청), 한국도로공사, 시 · 도, 시 · 군 · 구', '「도로법」 제23조'],
    nonmgr: ['도로관리청의 허가를 받아 시행', '민자도로, 개발사업자가 국도 · 시도를 넓히거나 잇는 공사 등 (관리청이 아닌 자)', '「도로법」 제36조'],
    ucp: ['도시 · 군계획시설사업으로 시행', '도시 · 군관리계획으로 결정한 도로를 따로 실시계획 인가받아 시행 (시 · 군 직접, LH 연계도로, 지정 시행자)', '「국토계획법」 제86조 · 제88조'],
    part: ['다른 개발사업 안의 도로', '택지 · 산업단지 · 도시개발 · 송전선로 등 주된 사업 승인에 도로가 함께 들어가는 경우', '별표 3 비고 1 · 5 · 6'],
    other: ['임도 · 농어촌도로 · 사도', '「도로법」 제10조 도로가 아닌 도로', '별표 3 제12호 나목 · 제5호'],
  };
  const ROADS = {
    hw: ['고속국도', '「도로법」 제10조제1호'], nat: ['일반국도', '「도로법」 제10조제2호'], metro: ['특별시도 · 광역시도', '「도로법」 제10조제3호'],
    prov: ['지방도', '「도로법」 제10조제4호'], natSup: ['국가지원지방도', '「도로법」 제15조제2항'], si: ['시도', '「도로법」 제10조제5호'], gun: ['군도', '「도로법」 제10조제6호'], gu: ['구도', '「도로법」 제10조제7호'],
    uGen: ['일반도로', '「국토계획법 시행령」 제2조제2항제1호 가목', 'ucp'], uExp: ['자동차전용도로', '같은 호 나목', 'ucp'], uPed: ['보행자전용도로', '같은 호 다목', 'ucp'], uPri: ['보행자우선도로', '같은 호 라목', 'ucp'],
    uBike: ['자전거전용도로', '같은 호 마목', 'ucp'], uHigh: ['고가도로', '같은 호 바목', 'ucp'], uUnder: ['지하도로', '같은 호 사목', 'ucp'],
    forest: ['임도', '「산림자원법」 제2조제1호라목', 'x'], farm: ['농어촌도로', '「농어촌도로 정비법」', 'o'], private: ['사도', '「사도법」', 'o'],
  };
  // 도로관리청별로 시행할 수 있는 도로 (「도로법」 제23조 · 제31조제2항 · 제112조)
  const MGR = {
    molit: ['국토교통부 (지방국토관리청)', [['hw'], ['nat'], ['natSup', '관계 행정청의 도로공사를 직접 시행 (제32조제1항)'], ['prov', '관계 행정청의 도로공사를 직접 시행 (제32조제1항)'], ['metro', '관계 행정청의 도로공사를 직접 시행 (제32조제1항)']], '고속국도 · 일반국도, 국가지원지방도 등 대행'],
    ex: ['한국도로공사', [['hw', '국토교통부장관 권한 대행 (제112조)']], '고속국도 업무 대행 범위에서 도로관리청으로 봄 (제112조제2항)'],
    prov: ['도지사 · 특별자치도지사', [['prov'], ['natSup', '국가지원지방도 (제23조제1항제2호)'], ['nat', '일반국도 중 국토교통부장관이 맡긴 구간 (제31조제2항)'], ['si', '시장 · 군수 도로공사를 직접 시행 (제32조제2항)'], ['gun', '시장 · 군수 도로공사를 직접 시행 (제32조제2항)']], '지방도 · 국가지원지방도'],
    metro: ['특별시장 · 광역시장 · 특별자치시장', [['metro'], ['nat', '동(洞) 지역의 일반국도 (제23조제2항제1호)'], ['si', '특별자치시의 시도'], ['prov', '특별자치시 동 지역의 지방도 (제23조제2항제2호)'], ['natSup', '특별시 · 광역시 · 특별자치시 구간 (제23조제1항제2호)'], ['gu', '구청장 · 군수 도로공사를 직접 시행 (제32조제2항)'], ['gun', '구청장 · 군수 도로공사를 직접 시행 (제32조제2항)']], '특별시도 · 광역시도 등'],
    city: ['시장', [['si'], ['nat', '시 동(洞) 지역의 일반국도 (제23조제2항제3호)'], ['prov', '시 동 지역의 지방도 (제23조제2항제3호)']], '시도 등'],
    gun: ['군수', [['gun']], '군도'], gu: ['구청장', [['gu']], '구도'],
  };
  const LAWROADS = ['hw', 'nat', 'natSup', 'prov', 'metro', 'si', 'gun', 'gu'];
  const UCPROADS = ['uGen', 'uExp', 'uUnder', 'uHigh', 'uPed', 'uPri', 'uBike'];
  const PUB = { gov: '국가 · 지방자치단체', pi: '공공기관', lpe: '지방공기업', priv: '민간' };
  const KIND = { new: '신설', ext: '확장 (차로 수 증가)', both: '신설 + 확장', wid: '폭만 넓힘 (차로 수 그대로)' };
  const UCPW = { self: '시장 · 군수 등이 직접 시행', upper: '국토교통부장관 · 도지사가 직접 시행', desig: '시행자로 지정받은 자가 시행' };
  const NMK = { ppp: '민자도로', perm: '그 밖의 허가 공사' };
  const PART = { ind: '산업단지에 추가하는 도로', acc: '송전선로 · 산지 개발 등의 공사용 진입도로', deem: '그 밖의 개발사업 (도로 인 · 허가 의제)' };

  // ------------------------------------------------------------ 화면 부품
  const opt = (name, v, title, sub, law) => `<button type="button" class="opt ${A[name] === v ? 'sel' : ''}" data-n="${name}" data-v="${v}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}${law ? `<span class="law">${law}</span>` : ''}</button>`;
  const yn = (name, yes = '예', no = '아니오') => `<div class="yn"><button type="button" data-n="${name}" data-v="y" class="${A[name] === 'y' ? 'sel' : ''}">${yes}</button><button type="button" data-n="${name}" data-v="n" class="${A[name] === 'n' ? 'sel' : ''}">${no}</button></div>`;
  const field = (name, t, sub, unit) => `<div class="field"><div class="t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="num"><input inputmode="decimal" data-f="${name}" value="${esc(A[name] ?? '')}" placeholder="0"><span>${unit}</span></div></div>`;
  const ynField = (name, t, sub) => `<div class="field"><div class="t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div>${yn(name)}</div>`;
  const note = (h, body, src, cls = '') => `<div class="note ${cls}"><div class="h">${h}</div>${body}${src ? `<span class="src">근거: ${src}</span>` : ''}</div>`;
  const tag = (t, c) => `<span class="tag ${c}">${t}</span>`;

  // ------------------------------------------------------------ 파생 값
  const rd = () => ROADS[A.road] || ['-', ''];
  const is5 = () => !!A.road && ROADS[A.road][2] !== 'x';                 // 별표 3 제5호 도로
  const isUcpRoad = () => (ROADS[A.road] || [])[2] === 'ucp';
  const noCond = () => A.road === 'hw' || A.road === 'uExp' || A.road === 'uUnder' || A.expu === 'exp' || A.expu === 'under';   // 도시지역 폭 25m 조건 예외
  const kindEff = () => A.kind === 'wid' ? (A.route === 'y' ? 'new' : 'none') : A.kind;
  const pubOf = () => A.who === 'mgr' ? (A.mgrWho === 'ex' ? 'pi' : 'gov') : (A.who === 'ucp' && A.ucpWho !== 'desig') ? 'gov' : A.pub;
  const infraType = () => A.who === 'ucp';
  const roadList = () => {
    if (A.who === 'mgr') return (MGR[A.mgrWho] || MGR.molit)[1];
    if (A.who === 'ucp') return UCPROADS.map(k => [k]);
    if (A.who === 'other') return [['forest', '산림 안의 임도 설치'], ['farm', '면도 · 이도 · 농도'], ['private', '개인이 만드는 도로']];
    return LAWROADS.map(k => [k]);
  };
  const whoLine = () => {
    let s = (WHO[A.who] || [''])[0];
    if (A.who === 'mgr' && MGR[A.mgrWho]) s += ` (${MGR[A.mgrWho][0]})`;
    if (A.who === 'ucp' && A.ucpWho) s += ` (${UCPW[A.ucpWho]})`;
    if (A.who === 'nonmgr' && A.nmKind) s += ` (${NMK[A.nmKind]})`;
    if (A.who === 'part' && A.partKind) s += ` (${PART[A.partKind]})`;
    return s;
  };

  // ------------------------------------------------------------ 계산: 환경영향평가 (별표 3 제5호)
  function calcEIA() {
    const flags = [];
    if (A.road === 'forest') {
      const L = num(A.fLen), P = A.fPub === 'y', th = P ? 4 : 8, idx = L / th;
      return { forest: true, idx, state: idx >= 1 ? 'yes' : 'no', which: idx >= 1 ? [P ? '제12호 나목 2)' : '제12호 나목 1)'] : [], rows: [[P ? '임도 (공익용산지) 4km 이상' : '임도 노선 총길이 8km 이상', `${n3(L)}km / ${th}km`, idx]], flags };
    }
    if (!is5()) return { na: true, idx: 0, state: 'na', rows: [], which: [], flags: [`${rd()[0]}는 「도로법」 제2조제1호 도로(제10조의 7가지)도 「국토계획법」 제2조제13호 도로도 아니어서 별표 3 제5호로 보지 않았습니다. 도시 · 군계획시설로 결정된 도로라면 처음으로 돌아가 '도시 · 군계획시설사업'을 고르세요.`] };
    if (A.road === 'farm') flags.push('농어촌도로: 노선 지정 · 공고로 도로에 관한 도시 · 군관리계획 결정이 의제되어(「농어촌도로 정비법」 제12조제1항제6호) 「국토계획법」 도로로 보고 제5호를 적용했습니다. 협의 시기는 원문에 직접 적혀 있지 않으니 협의기관에 확인하세요.');
    if (A.road === 'private') flags.push('사도: 「사도법」 도로가 별표 3 제5호(「도로법」 제2조제1호, 「국토계획법」 제2조제13호)에 드는지 원문만으로 정할 수 없습니다. 같은 길이 기준으로 계산한 참고값입니다.');
    const k = kindEff();
    if (k === 'none') return { na: true, idx: 0, state: 'na', rows: [], which: [], flags: ['폭만 넓히고 노선이 그대로면 비고 7의 "신설"(노선 변경 · 새 지역 개설)도 "확장"(차로 수 증가)도 아니어서 제5호 길이에 들어가지 않습니다.'] };
    let Nn = 0, U = 0, E = 0;
    if (k === 'new' || k === 'both') {
      if (noCond()) { if (k === 'new' && A.span === 'y') { Nn = num(A.nN); U = num(A.nU); } else Nn = num(A.nL); }
      else if (k === 'new' && A.zone === 'u') U = num(A.nU);
      else if (k === 'new' && A.zone === 'n') Nn = num(A.nN);
      else { Nn = num(A.nN); U = num(A.nU); }
    }
    let Ecount = 0;
    if (k === 'ext' || k === 'both') { Ecount = num(A.eL); if (A.base2 === 'y') E = Ecount; else if (Ecount > 0) flags.push(`확장 ${n3(Ecount)}km는 기존 도로가 왕복 2차로 미만이라 제5호 2)의 확장 길이에 넣지 않았습니다. 3)(신설 + 확장)의 확장에도 이 조건이 붙는지는 원문에 따로 없으니 협의기관에 확인하세요.`); }
    if (A.b4 === 'y') { const a = num(A.b4n), b = num(A.b4e); Nn += a; E += b; if (a || b) flags.push(`비고 4 합산: 같은 사업자가 동일 영향권역에서 하는 같은 종류 사업(신설 ${n3(a)}km, 확장 ${n3(b)}km)을 더했습니다. 준공된 선형사업은 합산에서 빼야 합니다 (비고 4 단서).`); }
    let Uc = 0, U4 = 0, Ux = 0;
    if (U > 0) { if (noCond() || A.w25 === 'y') Uc = U; else if (A.l4 === 'y') U4 = U; else Ux = U; }
    if (Ux > 0) flags.push(`도시지역 신설 ${n3(Ux)}km는 폭 25m 미만이고 왕복 4차로도 아니라 길이에 넣지 않았습니다 (별표 3 제5호 1) 괄호, "이하 같다").`);
    const cross = Nn > 0 && U > 0 && k === 'new', rows = [];
    let i1 = 0, i2 = 0, i3 = 0, i4 = 0;
    if (k === 'new' && !cross && (Nn + Uc) > 0) i1 = (Nn + Uc) / 4;
    if (k === 'new' && !cross) {
      rows.push(['1) 4km 이상 신설', `${n3(Nn + Uc)}km ÷ 4km`, i1]);
      if (U4 > 0) flags.push(`도시지역 신설 ${n3(U4)}km는 폭 25m 미만이지만 왕복 4차로 이상입니다. "왕복 4차로는 폭 25m 이상으로 본다"는 문구는 4)(도시 · 비도시에 걸친 신설)에 붙어 있어서, 도시지역 안에서만 하는 신설에도 적용되는지는 원문만으로 정할 수 없습니다. 길이에는 넣지 않았습니다.`);
    }
    if (cross) { i1 = (Nn + Uc) / 4; rows.push(['1) 4km 이상 신설', `${n3(Nn + Uc)}km ÷ 4km`, i1]); i4 = Nn / 4 + (Uc + U4) / 4; rows.push(['4) 도시 · 비도시에 걸친 신설', `${n3(Nn)} ÷ 4 + ${n3(Uc + U4)} ÷ 4`, i4]); }
    if (k === 'ext') { i2 = E / 10; rows.push(['2) 왕복 2차로 이상 기존 도로 10km 이상 확장', `${n3(E)}km ÷ 10km`, i2]); }
    if (k === 'both') {
      const Sn = Nn + Uc + U4;
      if (U4 > 0) flags.push(`신설 중 도시지역 ${n3(U4)}km는 폭 25m 미만 왕복 4차로입니다. 4차로 간주 문구가 3)에도 적용되는지 원문에 없어, 이 길이를 넣은 값입니다. 빼면 수치가 줄어듭니다.`);
      if (Sn > 0) { i1 = (Nn + Uc) / 4; rows.push(['1) 신설만 따로 볼 때', `${n3(Nn + Uc)}km ÷ 4km`, i1]); }
      if (E > 0) { i2 = E / 10; rows.push(['2) 확장만 따로 볼 때', `${n3(E)}km ÷ 10km`, i2]); }
      i3 = Sn / 4 + E / 10; rows.push(['3) 신설 + 확장', `${n3(Sn)} ÷ 4 + ${n3(E)} ÷ 10`, i3]);
    }
    if (A.b9 === 'y' && num(A.b9r) > 0) {
      const base = Math.max(i1, i2, i3, i4, 0), r9 = num(A.b9r);
      rows.push(['비고 9 연계 사업 합산', `${n3(base)} + ${n3(r9)}`, base + r9]);
      flags.push(`비고 9: 같은 사업자가 하나의 사업계획으로 연계한 다른 사업의 (규모 ÷ 별표 3 최소규모) ${n3(r9)}을 더했습니다. 합이 1 이상이면 평가서를 하나로 통합해 전체를 평가합니다.`);
    }
    const idx = Math.max(0, ...rows.map(r => r[2]));
    // 1) → 4) 순서대로 보고 처음 해당하는 항목을 적용 근거로 씀
    const first = rows.find(r => r[2] >= 1 - 1e-9);
    const which = first ? [first[0].startsWith('비고') ? '비고 9' : first[0].split(' ')[0]] : [];
    return { idx, rows, which, state: idx >= 1 - 1e-9 ? 'yes' : 'no', flags, Nn, Uc, U4, Ux, E };
  }
  function timing() {
    if (A.who === 'part' && A.partKind === 'ind') return '산업단지개발사업(별표 3 제2호)의 협의 요청시기를 따름 (비고 5)';
    if ((A.who === 'part' && A.partKind === 'deem') || A.deem === 'y') return `의제하려는 주된 사업${A.deemName ? '(' + esc(A.deemName) + ')' : ''}의 승인등 전 (별표 3 비고 1)`;
    if (A.road === 'forest') return '임도시설의 설치 전 (「산림자원법」 제9조제1항)';
    if (A.road === 'farm') return '확인 필요 (노선 지정 · 공고로 인 · 허가가 의제되므로 그 전으로 보임, 「농어촌도로 정비법」 제9조 · 제12조, 비고 1)';
    if (A.road === 'private') return '확인 필요 (「사도법」 개설 허가 등)';
    if (A.who === 'mgr') return '도로구역의 결정 전 (「도로법」 제25조)';
    if (A.who === 'nonmgr' && A.nmKind === 'ppp') return '공사 시행의 허가 전 (「도로법」 제36조)으로 적용한 사례가 많음. 확인 필요';
    if (A.who === 'nonmgr') return '공사 시행의 허가 전 (「도로법」 제36조)';
    if (A.who === 'ucp') return '실시계획의 인가 전 (「국토계획법」 제88조제2항)';
    return '-';
  }
  function timingNote() {
    if (A.who === 'ucp' && A.ucpWho !== 'desig') return '「국토계획법」 제88조제2항은 국토교통부장관 · 시 · 도지사 · 대도시 시장을 인가 대상에서 뺍니다. 시행자가 이들이면 받을 "인가"가 없으므로 협의 시기를 협의기관에 확인하세요.';
    if (A.who === 'nonmgr' && A.nmKind === 'ppp') return 'EIASS 민자도로 평가서 다수(발안~남양, 서부내륙, 봉담~송산 등)가 "관리청이 아닌 자가 시행하는 경우: 공사 시행의 허가 전" 행을 적용했습니다. 일부는 가) · 나) · 다)를 모두 적고 어느 것을 적용했는지 밝히지 않았습니다.';
    if (A.who === 'mgr' && A.mgrWho === 'ex') return '한국도로공사 고속국도 평가서 중에는 관리청이 아닌 자(나목, 공사 시행 허가 전)를 인용한 사례도 있습니다 (광주~나주 ME2016E003). 대행 범위를 확인하세요.';
    if (A.who === 'nonmgr') return '「도로법」 제36조제1항 단서(타공작물 관리자, 상급도로관리청의 접속구간, 경미한 유지 · 관리)에 해당해 허가 없이 시행하면 협의 시기를 따로 확인하세요.';
    return '';
  }
  function calcStrat(eia) {
    if (A.road === 'hw') {
      if (A.who !== 'mgr') return { yes: false, t: '해당 없음 (확인)', d: '고속국도 건설공사 계획(별표 2 제2호 가목1))은 국가 · 지자체가 타당성조사를 하는 공사일 때 대상입니다.' };
      const c = num(A.cost);
      if (A.feas === 'y' && c >= 500) return { yes: true, t: '별표 2 제2호 가목1) 대상', d: `타당성조사를 하는 총공사비 500억원 이상(${n0(c)}억원) 고속국도 건설공사 계획. 발주청이 타당성조사의 적정성을 검토하는 때 협의합니다.` };
      return { yes: false, t: '해당 없음', d: `고속국도는 국가 · 지자체가 타당성조사를 하는 총공사비 500억원 이상 공사일 때 대상입니다 (입력: 타당성조사 ${A.feas === 'y' ? '함' : A.feas === 'n' ? '안 함' : '미입력'}, ${n0(c)}억원).` };
    }
    if (is5() && eia.state === 'yes') {
      if (pubOf() === 'priv') return { yes: false, t: '확인 필요', d: '별표 2 제2호 마목2)는 「건설기술 진흥법 시행령」 제71조 · 제73조의 기본설계 · 실시설계(발주청)에서 노선을 정하는 때입니다. 민간 시행이면 발주청에 해당하는지 확인하세요.' };
      return { yes: true, t: '별표 2 제2호 마목2) 대상', d: '별표 3 제5호 규모 이상인 도로(고속국도 제외)의 건설공사 계획입니다. 기본설계 또는 실시설계에서 도로노선을 선정하는 때 협의합니다 (「건설기술 진흥법 시행령」 제71조 · 제73조).' };
    }
    if (A.road === 'farm') return { yes: false, t: '개별 사업은 해당 없음', d: '농어촌도로는 「농어촌도로 정비법」 제6조의 도로기본계획(계획 단위)이 계획 확정 전 전략환경영향평가 대상입니다 (별표 2 제2호 마목1)).' };
    return { yes: false, t: '해당 없음', d: '별표 2 제2호 마목2)는 별표 3 제5호 규모 이상인 도로에 한정됩니다.' };
  }
  function calcSmall() {
    const stOf = s => s.bigoFinal === '대상' ? 'yes' : s.bigoFinal === '제외' ? 'ex' : 'no';
    if (A.smode === 'cad') {
      const s = A.sop; if (!s) return { state: 'unk', d: '도면 판정 결과를 아직 받지 못했습니다.' };
      return { state: stOf(s), src: 'cad', s, sum: s.bigoSum, terms: s.terms || [] };
    }
    if (A.smode === 'man') {
      const R = window.SmallInput.calc(SM), s = R.out;
      if (!s.terms.length && !R.hits.length && !R.hitR && !R.hitG && !R.ex) return { state: 'unk', d: '입력한 면적이 없습니다.' };
      return { state: stOf(s), src: 'in', s, sum: s.bigoSum, terms: s.terms, R };
    }
    return { state: 'unk', d: '면적을 확인하지 않았습니다.' };
  }
  function calcOrd(eia, small) {
    const p = pubOf();
    const pubSmall = p && p !== 'priv' && small.state === 'yes';
    if (pubSmall) return { st: 'ex', t: '조례 평가 대상 아님', d: '국가 · 지자체 · 공공기관 · 지방공기업이 시행하는 사업으로서 소규모 환경영향평가 대상이면 조례 평가를 하지 않습니다 (법 제42조제1항 단서). 소규모만 합니다.' };
    const range = eia.na ? '별표 3 대상 종류가 아니어서 시 · 도지사가 미리 장관과 협의한 범위일 때만 조례 대상이 됩니다 (시행령 제58조제2호).'
      : eia.idx >= 0.5 ? `별표 3 기준의 ${n0(eia.idx * 100)}%라 시행령 제58조제1호 범위(50% 이상 100% 미만)입니다.` : `별표 3 기준의 ${n0(eia.idx * 100)}%라 50% 미만입니다. 시 · 도지사가 미리 장관과 협의한 범위일 때만 조례 대상이 됩니다 (시행령 제58조제2호).`;
    if (A.ord === 'y' && num(A.ordLen) > 0) {
      const tot = (eia.Nn || 0) + (eia.Uc || 0) + (eia.U4 || 0) + (eia.Ux || 0);
      const hit = tot >= num(A.ordLen);
      return { st: hit ? 'yes' : 'no', t: hit ? '조례 환경영향평가 대상' : '조례 기준 미달', d: `신설 ${n3(tot)}km / 조례 기준 ${n3(num(A.ordLen))}km. 조례마다 길이를 세는 방식이 다를 수 있으니 조례 원문으로 한 번 더 확인하세요. ${range}` };
    }
    if (A.ord === 'n') return { st: 'no', t: '조례 기준 없음', d: '사업지 시 · 도(또는 도 조례가 없는 인구 50만 이상 시)에 도로 기준이 없다고 답했습니다. ' + range };
    return { st: 'm', t: '조례 확인 필요', d: '사업지 시 · 도 조례에 도로 기준이 있는지 확인하세요. ' + range };
  }

  // ------------------------------------------------------------ 질문
  const S = {};
  const K0 = '1단계 · 사업시행자', K1 = '2단계 · 도로와 규모';
  S.who = {
    ph: 0, q: '사업시행자', ans: () => (WHO[A.who] || [])[0],
    html: () => `<div class="kicker">${K0}</div><h2>어떤 절차로 도로를 만드나요?</h2><p class="lead">시행자에 따라 고를 수 있는 도로와 협의 요청 시기가 정해집니다. 협의 시기는 마지막 결과에서 알려드립니다.</p>
      <div class="opts cols2">${Object.keys(WHO).map(k => opt('who', k, WHO[k][0], WHO[k][1], WHO[k][2])).join('')}</div>
      ${note('시행자에 따라 협의 시기가 갈립니다', '<ul><li>도로관리청: <b>도로구역 결정 전</b> (「도로법」 제25조)</li><li>관리청이 아닌 자: <b>공사 시행 허가 전</b> (같은 법 제36조)</li><li>도시 · 군계획시설사업: <b>실시계획 인가 전</b> (「국토계획법」 제88조제2항)</li><li>다른 사업 승인으로 의제되면: <b>주된 사업 승인 전</b> (비고 1)</li></ul>', '별표 3 제5호 협의 요청시기, 비고 1')}`,
    auto: true, next: () => ({ mgr: 'mgrWho', nonmgr: 'nmKind', ucp: 'ucpWho', part: 'partKind', other: 'road' })[A.who],
  };
  S.mgrWho = {
    ph: 0, q: '도로관리청', ans: () => (MGR[A.mgrWho] || [])[0],
    html: () => `<div class="kicker">${K0}</div><h2>어느 도로관리청인가요?</h2><p class="lead">관리청마다 맡는 도로가 정해져 있어, 다음 질문에서 그 도로만 보여드립니다.</p>
      <div class="opts">${Object.keys(MGR).map(k => opt('mgrWho', k, MGR[k][0], MGR[k][2])).join('')}</div>
      ${note('도로관리청은 「도로법」 제23조로 정합니다', '<ul><li>고속국도 · 일반국도: 국토교통부장관 (한국도로공사는 고속국도 업무를 대행하면 관리청으로 봄, 제112조)</li><li>국가지원지방도: 도지사 · 특별자치도지사 (특별시 · 광역시 · 특별자치시 구간은 그 시장)</li><li>그 밖의 도로: 노선을 지정한 행정청</li><li>시 동(洞) 지역의 일반국도 · 지방도는 그 시장 (제23조제2항)</li></ul>', '「도로법」 제23조 · 제31조 · 제112조')}`,
    auto: true, next: () => 'road',
  };
  S.nmKind = {
    ph: 0, q: '허가 공사 종류', ans: () => NMK[A.nmKind],
    html: () => `<div class="kicker">${K0}</div><h2>어떤 허가 공사인가요?</h2><p class="lead">둘 다 「도로법」 제36조 공사 시행 허가 대상입니다. 민자도로는 협의 시기 안내가 달라 따로 묻습니다.</p>
      <div class="opts">${opt('nmKind', 'ppp', NMK.ppp, '「사회기반시설에 대한 민간투자법」에 따른 도로 (고속도로 · 터널 · 교량 등)', '민간투자법')}${opt('nmKind', 'perm', NMK.perm, '물류단지 · 관광지 · 아파트 등 개발사업자가 관리청 도로를 넓히거나 잇고 넘겨주는 공사 등', '「도로법」 제36조')}</div>`,
    auto: true, next: () => 'pub',
  };
  S.ucpWho = {
    ph: 0, q: '도시 · 군계획시설 시행자', ans: () => UCPW[A.ucpWho],
    html: () => `<div class="kicker">${K0}</div><h2>도시 · 군계획시설사업의 시행자는 누구인가요?</h2><p class="lead">지정받은 자일 때만 시행자 성격을 한 번 더 묻습니다.</p>
      <div class="opts">${opt('ucpWho', 'self', UCPW.self, '특별시장 · 광역시장 · 특별자치시장 · 특별자치도지사 · 시장 · 군수', '제86조제1항~제3항')}${opt('ucpWho', 'upper', UCPW.upper, '국가계획 · 광역도시계획과 관련된 경우', '제86조제4항')}${opt('ucpWho', 'desig', UCPW.desig, 'LH · 지방공사 · 민간 등', '제86조제5항')}</div>
      ${note('도시 · 군계획시설 도로는 도로법 등급이 아니라 시설 종류로 봅니다', '<p>그래서 다음 질문에는 지방도 같은 도로법 등급 대신 <b class="hl">일반도로 · 자동차전용도로 · 지하도로</b> 등이 나옵니다. 자동차전용도로와 지하도로는 도시지역 폭 25m 조건이 없습니다.</p>', '「국토계획법」 제86조, 시행령 제2조제2항제1호')}`,
    auto: true, next: () => A.ucpWho === 'desig' ? 'pub' : 'road',
  };
  S.partKind = {
    ph: 0, q: '다른 개발사업', ans: () => PART[A.partKind],
    html: () => `<div class="kicker">${K0}</div><h2>어떤 사업 안의 도로인가요?</h2><p class="lead">주된 사업에 따라 도로를 따로 볼지, 주된 사업에 넣어 볼지가 갈립니다. 개발사업 때문에 만드는 도로라도 <b>도로를 따로 도시 · 군관리계획으로 결정하고 따로 평가하면</b> 처음으로 돌아가 도시 · 군계획시설사업을 고르세요 (예: 탕정 중로1-19, LH 연계도로 소규모 GG20260227).</p>
      <div class="opts">${opt('partKind', 'ind', PART.ind, '산업단지개발사업에 도로건설사업을 추가', '비고 5')}${opt('partKind', 'acc', PART.acc, '345kV 송전선로(제3호 다목2) · 라목2)), 산지 개발(제12호), 제17호 사업', '비고 6')}${opt('partKind', 'deem', PART.deem, '택지 · 도시개발 · 물류단지 등의 승인으로 도로 인 · 허가가 함께 처리됨', '비고 1')}</div>
      ${note('주된 사업과의 관계', '<ul><li><b>비고 5</b>: 산업단지에 도로건설사업을 추가하면 범위는 제5호를 따르고, 협의 시기는 산업단지(제2호)를 따릅니다.</li><li><b>비고 6</b>: 송전선로 · 산지 개발 · 제17호 사업의 공사용 진입도로는 <b class="hl">그 사업 평가서에 넣습니다</b>. 도로만 따로 판단하지 않습니다.</li><li><b>비고 1</b>: 다른 법령으로 승인이 의제돼도 도로가 제5호 규모면 대상이고, 협의는 주된 사업 승인 전입니다.</li></ul>', '별표 3 비고 1 · 5 · 6')}`,
    auto: true, next: () => A.partKind === 'acc' ? 'result' : 'pub',
  };
  S.pub = {
    ph: 0, q: '시행자 성격', ans: () => PUB[A.pub],
    html: () => `<div class="kicker">${K0}</div><h2>시행자는 어떤 기관인가요?</h2><p class="lead">시 · 도 조례 환경영향평가를 할지에 영향을 줍니다.</p>
      <div class="opts">${opt('pub', 'gov', '국가 · 지방자치단체', '다른 지자체 포함')}${opt('pub', 'pi', '공공기관', '「공공기관의 운영에 관한 법률」 (LH, 도로공사 등)')}${opt('pub', 'lpe', '지방공기업', '「지방공기업법」 (도시공사 등)')}${opt('pub', 'priv', '민간', '민간 사업자')}</div>
      ${note('공공 시행 + 소규모 대상이면 조례 평가는 빠집니다', '<p>국가 · 지자체 · 공공기관 · 지방공기업이 시행하는 사업이 <b class="hl">소규모 환경영향평가 대상이면 조례 평가를 하지 않습니다</b>.</p>', '환경영향평가법 제42조제1항 단서')}`,
    auto: true, next: () => A.who === 'other' ? (A.road === 'forest' ? 'eia' : 'kind') : 'road',
  };
  S.road = {
    ph: 1, q: '도로 종류', ans: () => rd()[0],
    html: () => {
      const list = roadList();
      return `<div class="kicker">${K1}</div><h2>어떤 도로인가요?</h2><p class="lead">${esc(whoLine())}가 시행할 수 있는 도로만 보여드립니다.</p>
      <div class="opts">${list.map(([k, sub]) => opt('road', k, ROADS[k][0], sub || '', ROADS[k][1])).join('')}</div>
      ${A.who === 'other' ? note('임도 · 농어촌도로 · 사도', '<ul><li>임도는 제5호가 아니라 <b>제12호 나목</b>(노선 8km 이상, 공익용산지 4km 이상)으로 봅니다.</li><li>농어촌도로는 노선을 지정 · 공고하면 도로에 관한 <b class="hl">도시 · 군관리계획 결정과 실시계획 인가가 의제</b>됩니다 (「농어촌도로 정비법」 제12조제1항제6호). 그래서 「국토계획법」 도로로 보고 제5호 길이로 판단합니다.</li><li>사도는 제5호 해당 여부를 원문만으로 정할 수 없어, 같은 길이 기준으로 계산하되 "확인 필요"로 표시합니다.</li></ul>', '별표 3 제5호 · 제12호 나목') : ''}`;
    },
    auto: true, next: () => A.road === 'forest' ? 'forest' : (A.road === 'farm' || A.road === 'private') ? 'pub' : (A.road === 'hw' || isUcpRoad()) ? 'kind' : 'expu',
  };
  S.expu = {
    ph: 1, q: '자동차전용 · 지하도로', ans: () => ({ exp: '자동차전용도로', under: '지하도로', none: '둘 다 아님' })[A.expu],
    html: () => `<div class="kicker">${K1}</div><h2>자동차전용도로나 지하도로인가요?</h2><p class="lead">이 두 가지는 고속국도처럼 도시지역 폭 25m 조건 없이 길이만으로 봅니다.</p>
      <div class="opts cols2">${opt('expu', 'exp', '자동차전용도로', '「국토계획법 시행령」 제2조제2항제1호 나목')}${opt('expu', 'under', '지하도로', '「국토계획법 시행령」 제2조제2항제1호 사목')}${opt('expu', 'none', '둘 다 아님', '일반 도로')}</div>
      ${note('도시지역은 폭 25m 이상 도로만 셉니다', '<p>제5호 1)은 "도시지역에서는 <b class="hl">폭 25미터 이상의 도로인 경우만</b>"이라고 정하고, 고속국도 · 자동차전용도로 · 지하도로는 뺍니다. 괄호 끝 "이하 같다" 때문에 3) · 4)의 신설에도 같은 조건이 붙습니다.</p>', '별표 3 제5호 1)')}`,
    auto: true, next: () => 'kind',
  };
  S.kind = {
    ph: 1, q: '사업 내용', ans: () => KIND[A.kind],
    html: () => `<div class="kicker">${K1}</div><h2>새로 만드나요, 넓히나요?</h2><p class="lead">비고 7의 정의대로 고르세요.</p>
      <div class="opts cols2">${opt('kind', 'new', '신설', '기존 노선을 바꾸거나 새 지역에 도로를 냄')}${opt('kind', 'ext', '확장', '기존 노선의 차로 수를 늘림')}${opt('kind', 'both', '신설 + 확장', '두 가지를 함께 함')}${opt('kind', 'wid', '폭만 넓힘', '차로 수는 그대로')}</div>
      ${note('신설과 확장의 뜻 (비고 7)', '<p><b class="hl">신설</b> = 기존 노선을 변경하거나, 기존 노선이 없는 새 지역에 도로를 개설하는 것</p><p><b class="hl">확장</b> = 기존 노선의 차로 수를 늘리는 것. 그래서 <b>폭만 넓히는 것은 확장이 아닙니다.</b></p>', '별표 3 비고 7')}`,
    auto: true, next: () => ({ new: noCond() ? 'span' : 'zone', ext: 'ext', both: 'both', wid: 'route' })[A.kind],
  };
  S.route = {
    ph: 1, q: '노선 변경', ans: () => A.route === 'y' ? '노선이 바뀜 (신설로 봄)' : '노선 그대로',
    html: () => `<div class="kicker">${K1}</div><h2>폭을 넓히면서 노선이 바뀌나요?</h2><p class="lead">노선을 바꾸면 비고 7에 따라 신설로 봅니다. 굽은 길을 펴는 <b>선형개량</b>도 노선이 바뀌는 것으로 보고 신설로 평가한 사례가 많습니다 (국도42호선 안흥~방림 등).</p>
      <div class="opts cols2">${opt('route', 'y', '노선이 바뀌어요', '선형개량 포함. 바뀌는 구간을 신설 길이로 봄')}${opt('route', 'n', '노선은 그대로예요', '제5호 길이에 들어가지 않음 → 소규모로')}</div>`,
    auto: true, next: () => A.route === 'y' ? (noCond() ? 'span' : 'zone') : 'smode',
  };
  S.span = {
    ph: 1, q: '도시 · 비도시', ans: () => A.span === 'y' ? '도시 · 비도시에 걸침' : '한쪽에만 있음',
    html: () => `<div class="kicker">${K1}</div><h2>신설 구간이 도시지역과 비도시지역에 걸쳐 있나요?</h2><p class="lead">${esc(A.road === 'hw' ? '고속국도' : A.expu === 'under' || A.road === 'uUnder' ? '지하도로' : '자동차전용도로')}는 폭 조건이 없어 길이만 봅니다.</p>
      <div class="opts cols2">${opt('span', 'y', '걸쳐 있어요', '도시 · 비도시 길이를 나눠 적기')}${opt('span', 'n', '안 걸쳐 있어요', '전체 길이만 적기')}</div>`,
    auto: true, next: () => 'lenNew',
  };
  S.zone = {
    ph: 1, q: '신설 위치', ans: () => ({ u: '도시지역', n: '비도시지역', b: '도시 · 비도시에 걸침' })[A.zone],
    html: () => `<div class="kicker">${K1}</div><h2>신설 구간은 어디에 있나요?</h2><p class="lead">도시지역은 「국토계획법」 제6조제1호의 주거 · 상업 · 공업 · 녹지지역입니다.</p>
      <div class="opts">${opt('zone', 'u', '도시지역', '폭 25m 이상인지 확인')}${opt('zone', 'n', '비도시지역', '관리 · 농림 · 자연환경보전지역')}${opt('zone', 'b', '두 곳에 걸쳐 있어요', '구간별 길이를 나눠 적기')}</div>
      ${note('도시지역으로 보는 곳', '<p>용도지구가 아니라 <b class="hl">용도지역</b>으로 나눕니다. 녹지지역도 도시지역입니다.</p><ul><li>국가 · 일반 · 도시첨단산업단지, 택지개발지구, 전원개발사업구역 등은 도시지역으로 봅니다 (「국토계획법」 제42조제1항).</li><li>"비도시지역"은 법에 정의가 없어 도시지역이 아닌 나머지로 읽습니다.</li></ul>', '「국토계획법」 제6조 · 제36조 · 제42조')}`,
    auto: true, next: () => 'lenNew',
  };
  const w25Fields = () => ynField('w25', '도시지역 구간 폭이 25m 이상인가요?') + (A.w25 === 'n' ? ynField('l4', '왕복 4차로 이상인가요?', '4)에는 "왕복 4차로는 폭 25m 이상으로 본다"는 문구가 있음') : '');
  const w25ok = () => A.w25 === 'y' || (A.w25 === 'n' && !!A.l4);
  S.lenNew = {
    ph: 1, q: '신설 길이', ans: () => { const e = calcEIA(); return e.Uc + e.U4 + e.Ux > 0 && e.Nn > 0 ? `비도시 ${n3(e.Nn)} · 도시 ${n3(e.Uc + e.U4 + e.Ux)}km` : `${n3(e.Nn + e.Uc + e.U4 + e.Ux)}km`; },
    html: () => {
      let f = '';
      if (noCond()) f = A.span === 'y' ? field('nN', '비도시지역 구간', '', 'km') + field('nU', '도시지역 구간', '', 'km') : field('nL', '신설 길이', '', 'km');
      else if (A.zone === 'u') f = w25Fields() + field('nU', '신설 길이 (도시지역)', '', 'km');
      else if (A.zone === 'n') f = field('nN', '신설 길이 (비도시지역)', '', 'km');
      else f = field('nN', '비도시지역 구간', '', 'km') + field('nU', '도시지역 구간', '', 'km') + w25Fields();
      return `<div class="kicker">${K1}</div><h2>신설 구간은 몇 km인가요?</h2><p class="lead">승인받으려는 사업의 길이입니다 (비고 2).</p><div class="fields">${f}</div>
        ${note('계산 방법', '<ul><li>1) 신설 길이 ÷ 4km ≥ 1</li><li>4) 도시 · 비도시에 걸치면 (비도시 ÷ 4km) + (도시 ÷ 4km) ≥ 1</li></ul><p>1)부터 순서대로 봅니다. 도시지역 구간은 폭 25m 이상(고속국도 · 자동차전용 · 지하도로는 조건 없음)일 때만 길이에 넣습니다.</p>', '별표 3 제5호 1) · 4), 비고 2')}`;
    },
    valid: () => {
      if (noCond()) return A.span === 'y' ? num(A.nN) + num(A.nU) > 0 : num(A.nL) > 0;
      if (A.zone === 'u') return num(A.nU) > 0 && w25ok();
      if (A.zone === 'n') return num(A.nN) > 0;
      return num(A.nN) + num(A.nU) > 0 && (num(A.nU) === 0 || w25ok());
    },
    next: () => 'b49',
  };
  S.ext = {
    ph: 1, q: '확장 길이', ans: () => `${n3(num(A.eL))}km${A.base2 === 'y' ? ', 기존 왕복 2차로 이상' : ', 기존 왕복 2차로 미만'}`,
    html: () => `<div class="kicker">${K1}</div><h2>확장 구간은 몇 km인가요?</h2><p class="lead">차로 수를 늘리는 구간의 길이입니다.</p>
      <div class="fields">${ynField('base2', '기존 도로가 왕복 2차로 이상인가요?')}${field('eL', '확장 길이', '차로 수가 늘어나는 구간', 'km')}</div>
      ${note('확장은 10km가 기준', '<p>제5호 2)는 <b class="hl">왕복 2차로 이상인 기존 도로</b>를 <b class="hl">10km 이상</b> 확장하는 사업입니다.</p>', '별표 3 제5호 2)')}`,
    valid: () => num(A.eL) > 0 && !!A.base2, next: () => 'b49',
  };
  S.both = {
    ph: 1, q: '신설 · 확장 길이', ans: () => { const e = calcEIA(); return `신설 ${n3(e.Nn + e.Uc + e.U4 + e.Ux)} · 확장 ${n3(num(A.eL))}km`; },
    html: () => {
      const f = noCond() ? field('nL', '신설 길이', '', 'km')
        : field('nN', '신설 중 비도시지역 구간', '', 'km') + field('nU', '신설 중 도시지역 구간', '없으면 비워 두기', 'km') + (num(A.nU) > 0 ? w25Fields() : '');
      return `<div class="kicker">${K1}</div><h2>신설과 확장 길이를 각각 적어 주세요</h2><p class="lead">(신설 ÷ 4km) + (확장 ÷ 10km)의 합으로 봅니다.</p>
        <div class="fields">${f}${field('eL', '확장 길이', '차로 수가 늘어나는 구간', 'km')}${ynField('base2', '확장하는 기존 도로가 왕복 2차로 이상인가요?')}</div>
        ${note('신설 + 확장 (3))', `<p>${noCond() ? '이 도로는 폭 조건이 없어 신설 길이를 그대로 넣습니다.' : '신설 구간 중 도시지역은 폭 25m 이상일 때만 넣습니다 (1)의 "이하 같다").'}</p>`, '별표 3 제5호 3)')}`;
    },
    valid: () => (noCond() ? num(A.nL) > 0 : num(A.nN) + num(A.nU) > 0 && (num(A.nU) === 0 || w25ok())) && num(A.eL) > 0 && !!A.base2,
    next: () => 'b49',
  };
  S.b49 = {
    ph: 1, q: '비고 4 · 9 합산', ans: () => [A.b4 === 'y' ? '비고 4 합산' : '', A.b9 === 'y' ? '비고 9 합산' : ''].filter(Boolean).join(', ') || '해당 없음',
    html: () => `<div class="kicker">${K1}</div><h2>같은 사업자가 함께 하는 사업이 있나요?</h2><p class="lead">사업을 나눠 기준을 피하지 못하게 하는 규정입니다. 없으면 둘 다 "아니오".</p>
      <div class="fields">${ynField('b4', '비고 4 · 같은 영향권역의 다른 도로 구간', '같은 사업자가 동일 영향권역에서 하는 같은 종류 사업 (준공된 도로 제외)')}
      ${A.b4 === 'y' ? field('b4n', '그 사업의 신설 길이', '', 'km') + field('b4e', '그 사업의 확장 길이', '', 'km') : ''}
      ${ynField('b9', '비고 9 · 하나의 사업계획으로 묶인 다른 사업', '예: 도로와 택지를 한 계획으로 추진')}
      ${A.b9 === 'y' ? field('b9r', '다른 사업들의 (규모 ÷ 별표 3 최소규모) 합', '예: 택지 15만㎡ ÷ 30만㎡ = 0.5', '') : ''}</div>
      ${note('비고 4와 비고 9', '<ul><li><b>비고 4</b>: 같은 사업자가 동일 영향권역에서 같은 종류 사업을 해서 규모 합이 대상 규모에 이르면 전체가 대상. 준공된 선형사업은 빼고 셉니다.</li><li><b>비고 9</b>: 같은 사업자가 둘 이상의 사업을 하나의 사업계획으로 연계하면 (규모 ÷ 최소규모)의 합이 1 이상일 때 통합 평가 (복합사업이면 비고 10).</li></ul>', '별표 3 비고 4 · 9 · 10')}`,
    valid: () => !!A.b4 && !!A.b9, next: () => 'eia',
  };
  S.forest = {
    ph: 1, q: '임도 규모', ans: () => `${n3(num(A.fLen))}km${A.fPub === 'y' ? ', 공익용산지' : ''}`,
    html: () => `<div class="kicker">${K1}</div><h2>임도 노선은 얼마나 되나요?</h2><p class="lead">임도는 노선 총길이로 판단합니다.</p>
      <div class="fields">${field('fLen', '노선 총길이', '설치하는 임도 전체 길이', 'km')}${ynField('fPub', '공익용산지에서 하나요?', '「산지관리법」 제4조제1항제1호나목')}</div>
      ${note('임도는 제12호 나목', '<ul><li>노선 총길이 <b class="hl">8km 이상</b></li><li>공익용산지에서는 <b class="hl">4km 이상</b></li></ul><p>협의는 임도시설 설치 전에 요청합니다.</p>', '별표 3 제12호 나목, 「산림자원법」 제9조제1항')}`,
    valid: () => num(A.fLen) > 0 && A.fPub, next: () => 'pub',
  };
  S.eia = {
    ph: 2, q: '환경영향평가', ans: () => ({ yes: '대상', no: '대상 아님', na: '제5호 해당 없음' })[calcEIA().state],
    html: () => {
      const r = calcEIA();
      const head = r.state === 'yes' ? '환경영향평가 대상입니다' : '환경영향평가 대상이 아닙니다';
      const tb = r.rows.length ? `<table class="calc"><tr><th>항목</th><th>계산</th><th style="text-align:right">수치</th><th>판정</th></tr>${r.rows.map(x => `<tr class="${x[2] >= 1 - 1e-9 ? 'hit' : ''}"><td>${x[0]}</td><td>${x[1]}</td><td class="n"><b>${n3(x[2])}</b></td><td>${x[2] >= 1 - 1e-9 ? tag('해당', 'y') : tag('미달', 'n')}</td></tr>`).join('')}</table>` : '';
      return `<div class="kicker">3단계 · 환경영향평가</div><h2>${head}</h2><p class="lead">${r.state === 'yes' ? `${r.forest ? '' : '별표 3 제5호 '}${r.which.join(', ')}에 해당합니다. 협의 시기는 결과에서 알려드립니다.` : r.na ? '제5호 길이에 들어가는 구간이 없습니다. 다음으로 소규모 환경영향평가를 봅니다.' : `가장 큰 수치가 ${n3(r.idx)}로 1에 못 미칩니다. 다음으로 소규모 환경영향평가를 봅니다.`}</p>${tb}
        ${r.flags.map(f => note('이 부분은 확인하세요', `<p>${f}</p>`, '', 'warn')).join('')}`;
    },
    valid: () => true, next: () => calcEIA().state === 'yes' ? 'fin' : 'smode',
  };
  S.fin = {
    ph: 2, q: '협의 시기 확인', ans: () => A.deem === 'y' ? '인 · 허가 의제' : '의제 없음',
    html: () => `<div class="kicker">3단계 · 협의 시기</div><h2>마지막으로 확인할게요</h2><p class="lead">협의 요청 시기와 전략환경영향평가 판정에 씁니다.</p>
      <div class="fields">${A.who === 'part' ? '' : ynField('deem', '다른 사업 승인으로 도로 인 · 허가가 의제되나요?', '예: 산업단지 · 도시개발 승인 안에 도로가 들어 있음')}
      ${A.deem === 'y' && A.who !== 'part' ? `<div class="field"><div class="t"><b>주된 사업</b><small>예: 산업단지계획 승인</small></div><input class="txt" data-f="deemName" value="${esc(A.deemName || '')}"></div>` : ''}
      ${A.road === 'hw' && A.who === 'mgr' ? ynField('feas', '국가 · 지자체가 타당성조사를 하는 공사인가요?', '「건설기술 진흥법 시행령」 제81조') + field('cost', '총공사비', '', '억원') : ''}</div>
      ${A.who === 'part' && A.partKind === 'deem' ? `<div class="fields"><div class="field"><div class="t"><b>주된 사업</b><small>예: 도시개발사업 실시계획 인가</small></div><input class="txt" data-f="deemName" value="${esc(A.deemName || '')}"></div></div>` : ''}
      ${note('"의제"는 받은 것으로 본다는 뜻', '<p>큰 사업을 승인받으면 그 안의 다른 허가를 따로 받지 않아도 받은 것으로 처리합니다. 이때도 <b class="hl">도로가 제5호 규모면 환경영향평가 대상</b>이고, 협의는 주된 사업의 승인 전에 합니다.</p>', '별표 3 비고 1')}`,
    valid: () => (A.who === 'part' || !!A.deem) && (!(A.road === 'hw' && A.who === 'mgr') || !!A.feas), next: () => 'result',
  };
  S.ord = {
    ph: 3, q: '시 · 도 조례', ans: () => ({ y: `기준 있음 (${n3(num(A.ordLen))}km)`, n: '기준 없음', u: '모름' })[A.ord],
    html: () => {
      const r = calcEIA(), sm = calcSmall(), p = pubOf();
      const skip = p && p !== 'priv' && sm.state === 'yes';
      return `<div class="kicker">4단계 · 시 · 도 조례</div><h2>사업지 시 · 도 조례에 도로 기준이 있나요?</h2><p class="lead">${r.na ? '별표 3 제5호 길이에 들어가지 않는 사업입니다.' : `이 사업은 별표 3 기준의 <b>${n0(r.idx * 100)}%</b> 규모입니다.`}</p>
      ${skip ? note('이 사업은 조례 평가를 하지 않아요', '<p>공공 시행이면서 <b class="hl">소규모 환경영향평가 대상</b>이라 조례 평가는 빠집니다 (법 제42조제1항 단서). 아무거나 골라도 결과는 같습니다.</p>', '환경영향평가법 제42조제1항', 'ok') : ''}
      <div class="opts">${opt('ord', 'y', '있어요', '조례의 도로 신설 기준을 적을게요')}${opt('ord', 'n', '없어요', '조례에 도로 항목이 없음')}${opt('ord', 'u', '모르겠어요', '나중에 확인')}</div>
      ${A.ord === 'y' ? `<div class="fields" style="margin-top:14px">${field('ordLen', '조례 기준 (신설 길이)', '조례 원문의 숫자', 'km')}</div>` : ''}
      ${note('국가 기준보다 작아도 조례로 평가할 수 있어요', '<p>시 · 도(또는 도 조례가 없는 인구 50만 이상 시)는 조례로 정한 사업에 환경영향평가를 하게 할 수 있습니다.</p><ul><li>별표 3 기준의 <b class="hl">50% 이상 100% 미만</b>인 사업 (시행령 제58조제1호)</li><li>50% 미만 또는 별표 3에 없는 사업은 시 · 도지사가 미리 장관과 협의한 범위만 (제58조제2호)</li></ul>', '환경영향평가법 제42조, 시행령 제58조')}`;
    },
    auto: true, valid: () => A.ord && (A.ord !== 'y' || num(A.ordLen) > 0), next: () => 'result',
  };
  S.smode = {
    ph: 3, q: '소규모 면적 확인', ans: () => ({ cad: '노선 도면으로 판정', man: '면적 입력으로 판정', skip: '나중에' })[A.smode],
    html: () => `<div class="kicker">4단계 · 소규모 환경영향평가</div><h2>사업노선 도면이 있나요?</h2><p class="lead">소규모 환경영향평가는 길이가 아니라 <b>용도지역 · 지역 · 지구별 사업계획 면적</b>으로 봅니다.</p>
      <div class="opts cols2">${opt('smode', 'cad', '도면이 있어요', '사업노선 dwg · dxf를 올리면 용도지역 · 지역 · 지구를 자동으로 조회합니다 (소규모 판정 탭으로 이동)')}${opt('smode', 'man', '도면 없이 면적만 적을게요', 'EIASS 협의서나 토지이용계획확인서에 나온 면적을 그대로 입력')}${opt('smode', 'skip', '나중에 할게요', '지금은 건너뛰기')}</div>
      ${note('소규모는 "환경영향평가가 아니면" 봅니다', '<p>보전용도지역에서 하는 개발사업 중 <b class="hl">환경영향평가 대상이 아닌 사업</b>이 소규모 대상입니다 (두 조건 모두). 별표 4에는 도로 전용 항목이 없어 용도지역별 면적으로 판단합니다.</p><ul><li>도시지역 6만㎡ (녹지 1만㎡), 보전관리 5천, 생산관리 7,500, 계획관리 1만, 농림 7,500, 자연환경보전 5천, 개발제한구역 5천㎡ 등</li><li>둘 이상 지역에 걸치면 (면적 ÷ 기준)의 합이 1 이상이면 대상 (비고 9)</li></ul>', '환경영향평가법 제43조, 시행령 별표 4')}`,
    auto: true, next: () => A.smode === 'cad' ? 'scad' : A.smode === 'man' ? 'sman' : 'ord',
  };
  S.sman = {
    ph: 3, q: '면적 입력 판정', wide: true, ans: () => { const r = calcSmall(); return r.state === 'yes' ? `소규모 대상 (합 ${n3(r.sum)})` : r.state === 'ex' ? '제외 사업' : r.state === 'unk' ? '입력 없음' : `소규모 아님 (합 ${n3(r.sum)})`; },
    html: () => {
      if (SM.q1a === undefined && infraType()) SM.q1a = '4';
      return `<div class="kicker">4단계 · 소규모 환경영향평가 · 면적 입력</div><h2>지역 · 지구별 면적을 적어 주세요</h2><p class="lead">걸치는 곳만 적으면 오른쪽 판정이 바로 바뀝니다. 같은 입력이 <b>소규모 판정</b> 탭에도 그대로 들어갑니다.</p>
      <div class="sm-grid in-stage"><div>${window.SmallInput.form(SM)}</div><div class="sm-card sticky" id="wzRes">${window.SmallInput.result(SM).html}</div></div>`;
    },
    valid: () => true, next: () => 'ord',
  };
  S.scad = {
    ph: 3, q: '도면 판정', ans: () => A.sop ? `${A.sop.bigoFinal} (면적 ${n2(A.sop.total)}㎡)` : '결과 없음',
    html: () => `<div class="kicker">4단계 · 소규모 환경영향평가 · 도면</div><h2>소규모 판정 탭에서 도면을 올려 주세요</h2><p class="lead">위쪽 <b>소규모 판정</b> 탭에서 사업노선 도면을 올리고 <b>지역 · 지구 조회 · 판정</b>을 누른 뒤, <b>이 결과로 계속</b>을 누르면 여기로 돌아옵니다.</p>
        <button type="button" class="btn pri" data-act="gocad">소규모 판정 탭 열기</button>
        <div class="cad-res ${A.sop ? 'got' : ''}" id="cadRes">${cadSummary()}</div>
        ${note('도면이 없으면', '<p>이전으로 돌아가 <b class="hl">도면 없이 면적만 적을게요</b>를 고르면 면적 입력만으로 판정합니다.</p>')}`,
    valid: () => !!A.sop, next: () => 'ord',
  };
  function cadSummary() {
    const s = A.sop;
    if (!s) return '<b>아직 판정 결과가 없습니다.</b> 도면을 올리고 판정을 누르면 여기 결과가 뜹니다.';
    return `<b>받은 결과</b> · 사업계획 면적 ${n2(s.total)}㎡ · 비고 반영 판정 <b>${esc(s.bigoFinal)}</b> (비고 9 합산 ${n3(s.bigoSum)})<br>${(s.terms || []).map(t => `${esc(t.label)} ${n2(t.area)}㎡ / ${n0(t.min)}㎡`).join(' · ') || '걸치는 지역 · 지구 없음'}`;
  }
  S.result = {
    ph: 4, q: '결과', ans: () => '',
    html: () => {
      const e = calcEIA(), st = calcStrat(e);
      const small = e.state === 'yes' ? null : calcSmall();
      const ord = e.state === 'yes' ? null : calcOrd(e, small);
      if (A.who === 'part' && A.partKind === 'acc') return `<div class="kicker">결과</div><div class="verdict"><div class="lbl">종합 판정</div><div class="big">주된 사업의 평가서에 포함</div><div class="sub2">공사용 진입도로는 도로만 따로 판단하지 않습니다</div></div>${note('비고 6', '<p>별표 3 제3호 다목2) · 라목2)(345kV 지상송전선로), 제12호(산지 개발), 제17호 사업을 할 때 공사를 위한 진입도로와 부대시설을 설치하면 <b class="hl">그 대상사업의 평가서에 내용을 포함</b>해야 합니다. 주된 사업이 환경영향평가 대상인지부터 보세요.</p>', '별표 3 비고 6')}`;
      let big, sub = '';
      if (e.state === 'yes') { big = '환경영향평가 대상'; sub = `${e.forest ? '' : '별표 3 제5호 '}${e.which.join(', ')} · 협의: ${timing()}`; }
      else if (e.state === 'check') big = '환경영향평가 확인 필요';
      else if (small.state === 'unk' && e.na) { big = '환경영향평가 대상 아님 (제5호 해당 없음)'; sub = '소규모는 면적 확인 전'; }
      else if (small.state === 'yes') { big = '소규모 환경영향평가 대상'; sub = '환경영향평가 대상 아님 · 협의: 사업의 승인등 전'; }
      else if (small.state === 'ex') big = '소규모 환경영향평가 제외 사업';
      else if (small.state === 'unk') { big = '환경영향평가 대상 아님'; sub = '소규모는 면적 확인 전'; }
      else { big = '환경영향평가 · 소규모 모두 해당 없음'; sub = '시 · 도 조례 확인'; }
      if (ord && ord.st === 'yes') sub += (sub ? ' · ' : '') + '시 · 도 조례 환경영향평가 대상';
      const card = (no, t, tg, body, law) => `<div class="rcard"><h3><span class="no">${no}</span>${t} ${tg}</h3>${body}${law ? `<div class="law">근거: ${law}</div>` : ''}</div>`;
      let h = `<div class="kicker">결과</div><div class="verdict"><div class="lbl">종합 판정</div><div class="big">${st.yes ? '전략환경영향평가 대상 (계획 단계) · ' : ''}${big}</div>${sub ? `<div class="sub2">${sub}</div>` : ''}</div>`;
      h += card(1, '사업 성격', A.road === 'farm' ? tag('제5호 (의제)', 'm') : A.road === 'private' ? tag('확인 필요', 'c') : is5() ? tag('제5호 도로', 'y') : A.road === 'forest' ? tag('임도 · 제12호', 'm') : tag('제5호 밖', 'n'),
        `<div class="line">${esc(whoLine())} · ${esc(rd()[0])} (${rd()[1]})${A.expu && A.expu !== 'none' ? ' · ' + (A.expu === 'exp' ? '자동차전용도로' : '지하도로') : ''} · ${PUB[pubOf()] || '-'}${A.kind ? ' · ' + KIND[A.kind] : ''}</div>`, '별표 3 제5호 (「도로법」 제2조제1호, 「국토계획법」 제2조제13호), 비고 7');
      const tb = e.rows.length ? `<table class="calc"><tr><th>항목</th><th>계산</th><th style="text-align:right">수치</th><th>판정</th></tr>${e.rows.map(x => `<tr class="${x[2] >= 1 - 1e-9 ? 'hit' : ''}"><td>${x[0]}</td><td>${x[1]}</td><td class="n"><b>${n3(x[2])}</b></td><td>${x[2] >= 1 - 1e-9 ? tag('해당', 'y') : tag('미달', 'n')}</td></tr>`).join('')}</table>` : '';
      h += card(2, '환경영향평가', e.state === 'yes' ? tag('대상', 'y') : e.state === 'check' ? tag('확인 필요', 'c') : tag('대상 아님', 'n'),
        tb + (e.state === 'yes' ? `<div class="line" style="margin-top:8px">협의 요청 시기: <b>${timing()}</b></div>${timingNote() ? `<div class="line" style="font-size:13.5px;color:#9a6100">· ${timingNote()}</div>` : ''}` : (e.na ? `<div class="line">${e.flags.join(' ')}</div>` : '')), e.forest ? '별표 3 제12호 나목' : '별표 3 제5호 1)~4), 비고 2 · 4 · 7');
      h += card(3, '전략환경영향평가', st.yes ? tag('대상', 'y') : tag('해당 없음', 'n'), `<div class="line"><b>${st.t}</b> · ${st.d}</div>`, '환경영향평가법 제9조, 별표 2 제2호');
      if (ord) h += card(4, '시 · 도 조례 환경영향평가', ord.st === 'yes' ? tag('대상', 'y') : ord.st === 'm' ? tag('확인 필요', 'm') : tag(ord.st === 'ex' ? '제외' : '해당 없음', 'n'), `<div class="line"><b>${ord.t}</b> · ${ord.d}</div>`, '환경영향평가법 제42조, 시행령 제58조');
      if (small) {
        let body = '';
        if (small.src === 'cad') body = `<div class="line">도면 판정 결과: 사업계획 면적 <b>${n2(small.s.total)}㎡</b>, 비고 9 합산 <b>${n3(small.sum)}</b></div><table class="calc"><tr><th>지역 · 지구 (겹침 제거)</th><th style="text-align:right">면적(㎡)</th><th style="text-align:right">기준(㎡)</th><th style="text-align:right">면적 ÷ 기준</th></tr>${small.terms.map(t => `<tr class="${t.area >= t.min ? 'hit' : ''}"><td>${esc(t.label)}</td><td class="n">${n2(t.area)}</td><td class="n">${n0(t.min)}</td><td class="n">${n3(t.area / t.min)}</td></tr>`).join('') || '<tr><td colspan="4">걸치는 지역 · 지구 없음</td></tr>'}</table>`;
        else if (small.src === 'in') body = `<div class="line">면적 입력 판정: 사업계획 면적 <b>${n2(small.s.total)}㎡</b>, 비고 9 합산 <b>${n3(small.sum)}</b>${small.R.hits.length ? ` · 본표 기준 이상: ${small.R.hits.map(o => esc(o.r.no + '호' + (o.r.sub ? ' ' + o.r.sub + '목' : '') + ' ' + o.r.name)).join(', ')}` : ''}</div><table class="calc"><tr><th>지역 · 지구</th><th style="text-align:right">면적(㎡)</th><th style="text-align:right">기준(㎡)</th><th style="text-align:right">면적 ÷ 기준</th></tr>${small.terms.map(t => `<tr class="${t.area >= t.min ? 'hit' : ''}"><td>${esc(t.label)}</td><td class="n">${n2(t.area)}</td><td class="n">${n0(t.min)}</td><td class="n">${n3(t.area / t.min)}</td></tr>`).join('') || '<tr><td colspan="4">합산할 면적 없음</td></tr>'}</table>${small.R.skipped.length ? `<div class="line" style="font-size:13.5px;color:#4b5563">· 합산에서 뺀 항목: ${small.R.skipped.map(esc).join(', ')}</div>` : ''}${small.R.warns.map(x => `<div class="line" style="font-size:13.5px;color:#b3261e">· ${x}</div>`).join('')}`;
        else if (small.src === 'man') body = `<table class="calc"><tr><th>지역</th><th style="text-align:right">면적(㎡)</th><th style="text-align:right">기준(㎡)</th><th style="text-align:right">면적 ÷ 기준</th></tr>${small.rows.map(x => `<tr class="${x.r >= 1 ? 'hit' : ''}"><td>${esc(x.lab)}</td><td class="n">${n0(x.v)}</td><td class="n">${n0(x.th)}</td><td class="n">${n3(x.r)}</td></tr>`).join('') || '<tr><td colspan="4">입력한 면적 없음</td></tr>'}${small.rows.length > 1 ? `<tr><td colspan="3" style="text-align:right">비고 9 합</td><td class="n"><b>${n3(small.sum)}</b></td></tr>` : ''}</table>${small.notes.map(x => `<div class="line" style="font-size:13.5px;color:#4b5563">· ${x}</div>`).join('')}`;
        else body = `<div class="line">${small.d}</div>`;
        h += card(5, '소규모 환경영향평가', small.state === 'yes' ? tag('대상', 'y') : small.state === 'unk' ? tag('미확인', 'm') : small.state === 'ex' ? tag('제외', 'm') : tag('대상 아님', 'n'), body, '환경영향평가법 제43조, 시행령 별표 4');
      }
      const fl = e.flags;
      if (fl.length) h += note('결과를 쓰기 전에 확인하세요', `<ul>${fl.map(x => `<li>${x}</li>`).join('')}</ul>`, '', 'warn');
      h += note('이 결과는 검토 보조용입니다', '<p>법제처 현행 원문(환경영향평가법, 시행령 별표 2 · 3 · 4)을 기준으로 계산했습니다. 해석이 갈리는 부분은 위 "확인 필요"에 모았으니, 최종 판단은 원문과 협의기관 의견으로 하세요.</p>');
      return h;
    },
    final: true,
  };

  // ------------------------------------------------------------ 진행
  const trailOf = () => hist.filter(id => S[id] && S[id].q && S[id].ans && id !== 'result');
  function draw() {
    const st = S[cur];
    const ph = st.ph;
    $('#phases').innerHTML = PH.map((p, i) => `<div class="phase ${i < ph ? 'done' : i === ph ? 'now' : ''}"><i></i>${p}</div>`).join('');
    const tr = trailOf();
    $('#trail').innerHTML = tr.length ? tr.map(id => `<li data-j="${id}"><div class="q">${S[id].q}</div><div class="a">${esc(S[id].ans() || '-')}</div></li>`).join('') : '<li class="empty" style="list-style:none">아직 없음</li>';
    $('#wrap').classList.toggle('wide', !!st.wide);
    let h = st.html();
    const canNext = st.valid ? st.valid() : !!A[cur === 'special' ? 'special' : cur];
    h += `<div class="nav">${hist.length ? '<button class="btn sec" data-act="back">이전</button>' : ''}<span class="sp"></span>`;
    if (st.final) h += '<button class="btn sec" data-act="print">인쇄 · PDF</button><button class="btn pri" data-act="restart">새로 판단하기</button>';
    else if (!st.auto || A[cur] !== undefined) h += `${st.auto ? '' : ''}<button class="btn pri" data-act="next" ${canNext ? '' : 'disabled'}>다음</button>`;
    else h += '<span class="hint">하나를 고르면 다음으로 넘어갑니다</span>';
    h += '</div>';
    $('#stage').innerHTML = h;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function redrawKeep() { // 입력 중 다시 그릴 때 포커스 유지
    const a = document.activeElement, f = a && a.dataset && a.dataset.f, pos = a && a.selectionStart;
    draw();
    if (f) { const el = document.querySelector(`[data-f="${f}"]`); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) { /* 무시 */ } } }
  }
  function next() { const st = S[cur]; const n = st.next(); if (!n) return; hist.push(cur); cur = n; draw(); if (cur === 'scad' && !A.sop) showTab('small', 'cad'); }
  function back() { if (!hist.length) return; cur = hist.pop(); draw(); }
  function restart() { Object.keys(A).forEach(k => delete A[k]); Object.keys(SM).forEach(k => delete SM[k]); hist = []; cur = 'who'; draw(); if (tab === 'small') { $('#smForm').innerHTML = window.SmallInput.form(SM); smRes(); retBar(); } }

  // ------------------------------------------------------------ 탭: 도로사업 판단 / 소규모 판정
  function showTab(t, mode) {
    tab = t; if (mode) smMode = mode;
    document.querySelectorAll('#tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $('#tabRoad').hidden = t !== 'road'; $('#tabSmall').hidden = t !== 'small';
    $('#phases').hidden = t !== 'road'; $('#btnRestart').hidden = t !== 'road';
    document.body.classList.toggle('tab-small', t === 'small');
    document.body.classList.toggle('tab-cad', t === 'small' && smMode === 'cad');
    if (t === 'small') {
      document.querySelectorAll('#seg [data-sm]').forEach(b => b.classList.toggle('on', b.dataset.sm === smMode));
      $('#smCad').hidden = smMode !== 'cad'; $('#smIn').hidden = smMode !== 'in';
      const fr = $('#cadFrame');
      if (smMode === 'cad' && !fr.getAttribute('src')) fr.setAttribute('src', './?embed=1' + (infraType() ? '&q1a=4' : ''));
      if (smMode === 'in') { if (SM.q1a === undefined && infraType()) SM.q1a = '4'; $('#smForm').innerHTML = window.SmallInput.form(SM); smRes(); }
      retBar();
    } else draw();
    window.scrollTo({ top: 0 });
  }
  function smRes() { const el = $('#smRes'); if (el) el.innerHTML = window.SmallInput.result(SM).html; const w = $('#wzRes'); if (w) w.innerHTML = window.SmallInput.result(SM).html; }
  const waiting = () => ['smode', 'scad', 'sman'].includes(cur);
  function retBar() {
    const el = $('#ret');
    if (!waiting()) { el.hidden = true; return; }
    el.hidden = false;
    if (smMode === 'cad') {
      el.innerHTML = lastCad ? `<span><b>도면 판정 결과</b> ${esc(lastCad.bigoFinal)} · 면적 ${n2(lastCad.total)}㎡ · 비고 9 합 ${n3(lastCad.bigoSum)}</span><button type="button" class="btn pri" data-ret="cad">이 결과로 도로사업 판단 계속</button>`
        : '<span>도로사업 판단 4단계에서 왔습니다. 도면을 올리고 <b>판정</b>을 누르면 여기에 계속 버튼이 생깁니다.</span>';
    } else {
      const R = window.SmallInput.calc(SM);
      el.innerHTML = `<span><b>면적 입력 판정</b> ${esc(R.final)} · 비고 9 합 ${n3(R.sum)}</span><button type="button" class="btn pri" data-ret="in">이 결과로 도로사업 판단 계속</button>`;
    }
  }
  function backToRoad(mode) {
    const i = hist.indexOf('smode');
    if (i >= 0) hist = hist.slice(0, i + 1); else if (cur === 'smode') hist.push('smode');
    if (mode === 'cad') { A.smode = 'cad'; A.sop = lastCad; hist.push('scad'); } else { A.smode = 'man'; hist.push('sman'); }
    cur = 'ord';
    showTab('road');
  }
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
  $('#seg').addEventListener('click', e => { const b = e.target.closest('[data-sm]'); if (b) showTab('small', b.dataset.sm); });
  $('#ret').addEventListener('click', e => { const b = e.target.closest('[data-ret]'); if (b) backToRoad(b.dataset.ret); });
  // 면적 입력 (마법사 안과 소규모 판정 탭 공통)
  const onSm = (e, full) => {
    const k = e.target.dataset && e.target.dataset.s; if (!k) return;
    SM[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (full && (k === 'qHousing')) { // 기준 면적 표시가 바뀜
      document.querySelectorAll('.sm-form').forEach(f => { f.outerHTML = window.SmallInput.form(SM); });
    }
    smRes(); if (tab === 'small') retBar();
  };
  document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.s && e.target.type !== 'checkbox') onSm(e, false); });
  document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.s) onSm(e, true); });

  $('#stage').addEventListener('click', e => {
    const b = e.target.closest('[data-n],[data-act]'); if (!b) return;
    if (b.dataset.act) {
      const a = b.dataset.act;
      if (a === 'next') next(); else if (a === 'back') back(); else if (a === 'restart') restart(); else if (a === 'print') window.print();
      else if (a === 'gocad') showTab('small', 'cad');
      else if (a === 'split') { A.split = A.split === 'unk' ? '' : 'unk'; draw(); }
      return;
    }
    A[b.dataset.n] = b.dataset.v;
    const st = S[cur];
    if (st.auto && b.dataset.n === (cur === 'special' ? 'special' : cur) && !(cur === 'ord' && b.dataset.v === 'y')) { next(); return; }
    draw();
  });
  let tmr = null;
  $('#stage').addEventListener('input', e => {
    const f = e.target.dataset.f; if (!f) return;
    A[f] = e.target.value;
    clearTimeout(tmr); tmr = setTimeout(() => { // 버튼 상태와 조건부 질문만 갱신
      const st = S[cur]; const btn = document.querySelector('[data-act="next"]');
      const before = $('#stage').querySelectorAll('.field').length;
      const html = st.html(); const tmp = document.createElement('div'); tmp.innerHTML = html;
      if (tmp.querySelectorAll('.field').length !== before) redrawKeep();
      else if (btn) btn.disabled = !(st.valid ? st.valid() : true);
    }, 150);
  });
  $('#trail').addEventListener('click', e => {
    const li = e.target.closest('[data-j]'); if (!li) return;
    const id = li.dataset.j, i = hist.indexOf(id); if (i < 0) return;
    hist = hist.slice(0, i); cur = id; draw();
  });
  $('#btnRestart').addEventListener('click', restart);
  // 소규모 판정 도구(끼워 넣은 화면)에서 결과 받기
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'sopyeong-result') return;
    lastCad = e.data.data;
    if (A.smode === 'cad') A.sop = lastCad;
    if (tab === 'small') retBar();
    if (cur === 'scad') { const box = $('#cadRes'); if (box) { box.innerHTML = cadSummary(); box.classList.add('got'); } const btn = document.querySelector('[data-act="next"]'); if (btn) btn.disabled = false; }
  });
  window.ROAD_TEST = { A, SM, calcEIA, calcSmall, timing, calcStrat };
  draw();
})();
