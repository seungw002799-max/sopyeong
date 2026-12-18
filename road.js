/* 도로사업 환경평가 대상 판단 (질문을 따라가는 방식)
 * 근거: 환경영향평가법, 시행령 별표 2·3·4, 도로법, 국토계획법 (법제처 현행 원문 기준)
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
  let cur = 'type';
  const PH = ['사업 성격', '규모', '환경영향평가', '조례 · 소규모', '결과'];

  const ROADS = {
    hw: ['고속국도', '「도로법」 제10조제1호', 'law'], nat: ['일반국도', '「도로법」 제10조제2호', 'law'], metro: ['특별시도 · 광역시도', '「도로법」 제10조제3호', 'law'],
    prov: ['지방도', '「도로법」 제10조제4호', 'law'], si: ['시도', '「도로법」 제10조제5호', 'law'], gun: ['군도', '「도로법」 제10조제6호', 'law'], gu: ['구도', '「도로법」 제10조제7호', 'law'],
    ucp: ['도시 · 군계획시설 도로', '「국토계획법」 제2조제13호 도로', 'ucp'],
    forest: ['임도', '「산림자원법」 제2조제1호라목', 'forest'], farm: ['농어촌도로', '「농어촌도로 정비법」', 'other'], private: ['사도', '「사도법」', 'other'],
  };
  const EXEC = { mgr: '도로관리청이 시행', nonmgr: '관리청이 아닌 자가 시행', ucp: '도시 · 군계획시설사업으로 시행' };
  const PUB = { gov: '국가 · 지방자치단체', pi: '공공기관', lpe: '지방공기업', priv: '민간' };
  const KIND = { new: '신설', ext: '확장 (차로 수 증가)', both: '신설 + 확장', wid: '폭만 넓힘 (차로 수 그대로)' };

  // ------------------------------------------------------------ 화면 부품
  const opt = (name, v, title, sub, law) => `<button type="button" class="opt ${A[name] === v ? 'sel' : ''}" data-n="${name}" data-v="${v}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}${law ? `<span class="law">${law}</span>` : ''}</button>`;
  const yn = (name, yes = '예', no = '아니오') => `<div class="yn"><button type="button" data-n="${name}" data-v="y" class="${A[name] === 'y' ? 'sel' : ''}">${yes}</button><button type="button" data-n="${name}" data-v="n" class="${A[name] === 'n' ? 'sel' : ''}">${no}</button></div>`;
  const field = (name, t, sub, unit) => `<div class="field"><div class="t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="num"><input inputmode="decimal" data-f="${name}" value="${esc(A[name] ?? '')}" placeholder="0"><span>${unit}</span></div></div>`;
  const ynField = (name, t, sub) => `<div class="field"><div class="t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div>${yn(name)}</div>`;
  const note = (h, body, src, cls = '') => `<div class="note ${cls}"><div class="h">${h}</div>${body}${src ? `<span class="src">근거: ${src}</span>` : ''}</div>`;
  const tag = (t, c) => `<span class="tag ${c}">${t}</span>`;

  const isLawRoad = () => ['law', 'ucp'].includes((ROADS[A.type] || [])[2]);
  const special = () => A.type === 'hw' || A.special === 'exp' || A.special === 'under';

  // ------------------------------------------------------------ 계산: 환경영향평가 (별표 3 제5호)
  function calcEIA() {
    const flags = [];
    if (A.type === 'forest') {
      const L = num(A.fLen), P = A.fPub === 'y', th = P ? 4 : 8, idx = L / th;
      return { forest: true, idx, state: idx >= 1 ? 'yes' : 'no', which: idx >= 1 ? [P ? '제12호 나목 2)' : '제12호 나목 1)'] : [], rows: [[P ? '임도 (공익용산지) 4km 이상' : '임도 노선 총길이 8km 이상', `${n3(L)}km / ${th}km`, idx]], flags };
    }
    let Nn = 0, U = 0, E = 0;
    const kind = A.kind;
    if (kind === 'new' || kind === 'both') {
      if (A.split === 'unk') { Nn = num(A.nT); if (Nn > 0) flags.push('도시 · 비도시 구간을 모른다고 해서 전 구간을 비도시지역으로 계산했습니다. 도시지역 구간이 있고 폭이 25m 미만이면 그 길이는 빠지므로 결과가 달라질 수 있습니다.'); }
      else { Nn = num(A.nN); U = num(A.nU); }
    }
    let Ecount = 0;
    if (kind === 'ext' || kind === 'both') { Ecount = num(A.eL); if (A.base2 === 'y') E = Ecount; else if (Ecount > 0) flags.push(`확장 ${n3(Ecount)}km는 기존 도로가 왕복 2차로 미만이라 제5호 2)의 확장 길이에 넣지 않았습니다. 3)(신설 + 확장)에 넣을지는 원문에 따로 없으니 협의기관에 확인하세요.`); }
    if (A.b4 === 'y') { const a = num(A.b4n), b = num(A.b4e); Nn += a; E += b; if (a || b) flags.push(`비고 4 합산: 같은 사업자의 동일 영향권역 사업 (신설 ${n3(a)}km, 확장 ${n3(b)}km)을 더해 계산했습니다. 같은 종류의 사업인지, 준공된 선형사업(합산 제외)이 아닌지 확인하세요.`); }
    let Uc = 0, U4 = 0, Ux = 0;
    if (U > 0) { if (special() || A.w25 === 'y') Uc = U; else if (A.l4 === 'y') U4 = U; else Ux = U; }
    if (Ux > 0) flags.push(`도시지역 신설 ${n3(Ux)}km는 폭 25m 미만이라 길이에 넣지 않았습니다 (별표 3 제5호 1) 괄호).`);
    const cross = Nn > 0 && U > 0, rows = [];
    let i1 = 0, i2 = 0, i3 = 0, i4 = 0;
    if (!cross && (Nn + Uc + U4) > 0) {
      i1 = (Nn + Uc) / 4; rows.push(['1) 4km 이상 신설', `${n3(Nn + Uc)}km ÷ 4km`, i1]);
      if (U4 > 0) flags.push(`도시지역 신설 ${n3(U4)}km는 폭 25m 미만이지만 왕복 4차로 이상입니다. "왕복 4차로는 폭 25m 이상으로 본다"는 문구는 4)(도시 · 비도시에 걸친 신설)에만 있어서, 도시지역 안에서만 하는 신설에도 적용되는지는 원문만으로 정할 수 없습니다.`);
    }
    if (cross) { i4 = Nn / 4 + (Uc + U4) / 4; rows.push(['4) 도시 · 비도시에 걸친 신설', `${n3(Nn)} ÷ 4 + ${n3(Uc + U4)} ÷ 4`, i4]); }
    if (kind === 'ext' || kind === 'both' || E > 0) { i2 = E / 10; rows.push(['2) 왕복 2차로 이상 기존 도로 10km 이상 확장', `${n3(E)}km ÷ 10km`, i2]); }
    const S = cross ? Nn + Uc + U4 : Nn + Uc;
    if (S > 0 && E > 0) { i3 = S / 4 + E / 10; rows.push(['3) 신설 + 확장', `${n3(S)} ÷ 4 + ${n3(E)} ÷ 10`, i3]); }
    if (kind === 'wid') flags.push('폭만 넓히고 차로 수가 그대로면 비고 7의 "확장"이 아니므로 제5호 길이에 들어가지 않습니다.');
    const idx = Math.max(i1, i2, i3, i4, 0);
    const which = rows.filter(r => r[2] >= 1 - 1e-9).map(r => r[0].split(' ')[0]);
    let state = idx >= 1 - 1e-9 ? 'yes' : 'no';
    if (!isLawRoad()) { flags.unshift(`${ROADS[A.type][0]}는 별표 3 제5호가 직접 인용하는 도로(「도로법」 제2조제1호, 「국토계획법」 제2조제13호)가 아닙니다. 원문만으로는 대상 여부를 정할 수 없어 협의기관 확인이 필요합니다.`); if (state === 'yes') state = 'check'; }
    return { idx, rows, which, state, flags, Nn, Uc, U4, Ux, E };
  }
  function timing() {
    if (A.deem === 'y') return `의제하려는 주된 사업${A.deemName ? '(' + esc(A.deemName) + ')' : ''}의 승인등 전 (별표 3 비고 1)`;
    if (A.type === 'forest') return '임도시설의 설치 전 (「산림자원법」 제9조제1항)';
    return { mgr: '도로구역의 결정 전 (「도로법」 제25조)', nonmgr: '공사 시행의 허가 전 (「도로법」 제36조)', ucp: '실시계획의 인가 전 (「국토계획법」 제88조제2항)' }[A.exec] || '-';
  }
  function calcStrat(eia) {
    if (A.type === 'hw') {
      const c = num(A.cost);
      if (A.feas === 'y' && c >= 500) return { yes: true, t: '별표 2 제2호 가목1) 대상', d: `타당성조사를 하는 총공사비 500억원 이상(${n0(c)}억원) 고속국도 건설공사 계획. 발주청이 타당성조사의 적정성을 검토하는 때 협의합니다.` };
      return { yes: false, t: '해당 없음', d: `고속국도는 국가 · 지자체가 타당성조사를 하는 총공사비 500억원 이상 공사일 때 대상입니다 (입력: 타당성조사 ${A.feas === 'y' ? '함' : '안 함'}, ${n0(c)}억원).` };
    }
    if (isLawRoad() && eia.state === 'yes') return { yes: true, t: '별표 2 제2호 마목2) 대상', d: '별표 3 제5호 규모 이상인 도로(고속국도 제외)의 건설공사 계획입니다. 기본설계 또는 실시설계에서 도로노선을 선정하는 때 협의합니다 (「건설기술 진흥법 시행령」 제71조 · 제73조).' };
    if (A.type === 'farm') return { yes: false, t: '개별 사업은 해당 없음', d: '농어촌도로는 「농어촌도로 정비법」 제6조의 도로기본계획(계획 단위)이 계획 확정 전 전략환경영향평가 대상입니다 (별표 2 제2호 마목1)).' };
    return { yes: false, t: '해당 없음', d: '별표 2 제2호 마목2)는 별표 3 제5호 규모 이상인 도로에 한정됩니다.' };
  }
  // 소규모 (별표 4) 직접 입력
  const ZONES = [
    ['zUrb', '도시지역 (녹지지역 외)', 60000, 1, true], ['zGrn', '도시지역 중 녹지지역', 10000, 1, true], ['zCons', '보전관리지역', 5000, 1], ['zProd', '생산관리지역', 7500, 1], ['zPlan', '계획관리지역', 10000, 1], ['zAgri', '농림지역', 7500, 1], ['zNat', '자연환경보전지역', 5000, 1],
    ['zGb', '개발제한구역', 5000, 2], ['zMt1', '공익용산지', 10000, 4], ['zMt2', '공익용산지 외 산지', 30000, 4], ['zRiv', '하천구역', 10000, 7], ['zSriv', '소하천구역', 7500, 7], ['zEc', '생태 · 경관보전지역 (핵심 5,000 기준)', 5000, 3], ['zPk', '자연공원 (공원자연보존지구)', 5000, 5], ['zWt', '습지보호지역', 5000, 6], ['zGw', '지하수보전구역', 5000, 7],
  ];
  const infraType = () => A.exec === 'ucp' || A.type === 'ucp' || A.infra === 'y';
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
    if (A.smode !== 'old') return { state: 'unk', d: '면적을 확인하지 않았습니다.' };
    const notes = [];
    let rows = ZONES.map(z => ({ id: z[0], lab: z[1], th: z[2], g: z[3], urb: !!z[4], v: num(A[z[0]]) })).filter(x => x.v > 0);
    if (A.sanOnly !== 'y' && rows.some(x => x.g === 4)) { rows = rows.filter(x => x.g !== 4); notes.push('비고 8: 다른 법률 허가와 함께 시행하는 사업이라 제4호(산지)는 넣지 않았습니다.'); }
    if (rows.some(x => x.g !== 1 && x.g !== 4) && rows.some(x => x.g === 1)) { rows = rows.filter(x => x.g !== 1); notes.push('비고 2: 제2 · 3 · 5~8호 지역에도 걸치므로 제1호(용도지역)는 적용하지 않았습니다. 겹친 면적은 기준이 작은 쪽에만 넣어 주세요.'); }
    if (!infraType() && rows.some(x => x.urb)) { rows = rows.filter(x => !x.urb); notes.push('제1호 가목(도시지역)은 체육시설 · 골재 · 어항 · 기반시설(도시 · 군계획시설) · 지구단위계획 사업만 해당합니다. 도시 · 군계획시설로 하지 않는 도로는 가목에서 뺐습니다.'); }
    rows.forEach(x => { x.r = x.v / x.th; });
    const sum = rows.reduce((s, x) => s + x.r, 0), any = rows.some(x => x.r >= 1);
    return { state: (any || sum >= 1 - 1e-9) ? 'yes' : 'no', src: 'man', rows, sum, notes };
  }
  function calcOrd(eia, small) {
    const pubSmall = A.pub && A.pub !== 'priv' && small.state === 'yes';
    if (pubSmall) return { st: 'ex', t: '조례 평가 대상 아님', d: '국가 · 지자체 · 공공기관 · 지방공기업이 시행하는 사업으로서 소규모 환경영향평가 대상이면 조례 평가를 하지 않습니다 (법 제42조제1항 단서). 소규모만 합니다.' };
    const range = eia.idx >= 0.5 ? `별표 3 기준의 ${n0(eia.idx * 100)}%라 시행령 제58조제1호 범위(50% 이상 100% 미만)입니다.` : `별표 3 기준의 ${n0(eia.idx * 100)}%라 50% 미만입니다. 시 · 도지사가 미리 장관과 협의한 범위일 때만 조례 대상이 됩니다 (시행령 제58조제2호).`;
    if (A.ord === 'y' && num(A.ordLen) > 0) {
      const tot = A.split === 'unk' ? num(A.nT) : num(A.nN) + num(A.nU);
      const hit = tot >= num(A.ordLen);
      return { st: hit ? 'yes' : 'no', t: hit ? '조례 환경영향평가 대상' : '조례 기준 미달', d: `신설 ${n3(tot)}km / 조례 기준 ${n3(num(A.ordLen))}km. 조례마다 길이를 세는 방식이 다를 수 있으니 조례 원문으로 한 번 더 확인하세요. ${range}` };
    }
    if (A.ord === 'n') return { st: 'no', t: '조례 기준 없음', d: '사업지 시 · 도(또는 도 조례가 없는 인구 50만 이상 시)에 도로 기준이 없다고 답했습니다. ' + range };
    return { st: 'm', t: '조례 확인 필요', d: '사업지 시 · 도 조례에 도로 기준이 있는지 확인하세요. ' + range };
  }

  // ------------------------------------------------------------ 질문
  const S = {};
  S.type = {
    ph: 0, q: '도로 종류', ans: () => (ROADS[A.type] || [])[0],
    html: () => `<div class="kicker">1단계 · 사업 성격</div><h2>어떤 도로를 만드나요?</h2><p class="lead">도로의 근거 법에 따라 어느 표로 판단할지가 정해집니다.</p>
      <div class="grp-t">「도로법」 제10조의 도로</div><div class="opts">${['hw', 'nat', 'metro', 'prov', 'si', 'gun', 'gu'].map(k => opt('type', k, ROADS[k][0], '', ROADS[k][1])).join('')}</div>
      <div class="grp-t">「국토계획법」의 도로</div><div class="opts">${opt('type', 'ucp', ROADS.ucp[0], '도시 · 군관리계획으로 결정된 도로', ROADS.ucp[1])}</div>
      <div class="grp-t">그 밖의 도로</div><div class="opts">${opt('type', 'forest', '임도', '산림 안의 임도 설치', ROADS.forest[1])}${opt('type', 'farm', '농어촌도로', '면도 · 이도 · 농도', ROADS.farm[1])}${opt('type', 'private', '사도', '개인이 만드는 도로', ROADS.private[1])}</div>
      ${note('도로 환경영향평가는 별표 3 제5호로 봅니다', `<p>제5호의 대상은 <b class="hl">「도로법」 제2조제1호의 도로</b>(제10조에 열거된 7가지)와 <b class="hl">「국토계획법」 제2조제13호의 도로</b>입니다. 도로법 도로가 아니어도 국토계획법 도로면 대상이 될 수 있습니다.</p><ul><li>임도는 제5호가 아니라 <b>제12호 나목</b>(노선 8km 이상, 공익용산지 4km 이상)으로 봅니다.</li><li>농어촌도로 · 사도는 제5호가 직접 인용하지 않아 원문만으로 단정할 수 없습니다.</li></ul>`, '환경영향평가법 시행령 별표 3 제5호 · 제12호 나목')}`,
    auto: true, next: () => A.type === 'forest' ? 'forest' : A.type === 'hw' ? 'exec' : 'special',
  };
  S.special = {
    ph: 0, q: '자동차전용 · 지하도로', ans: () => ({ exp: '자동차전용도로', under: '지하도로', none: '해당 없음' })[A.special],
    html: () => `<div class="kicker">1단계 · 사업 성격</div><h2>자동차전용도로나 지하도로인가요?</h2><p class="lead">도시지역 안의 신설이라면 이 답에 따라 폭 기준이 붙거나 빠집니다.</p>
      <div class="opts cols2">${opt('special', 'exp', '자동차전용도로', '「국토계획법 시행령」 제2조제2항제1호 나목')}${opt('special', 'under', '지하도로', '「국토계획법 시행령」 제2조제2항제1호 사목')}${opt('special', 'none', '둘 다 아님', '일반 도로')}</div>
      ${note('도시지역은 폭 25m 이상 도로만 셉니다', `<p>별표 3 제5호 1)은 "도시지역에서는 <b class="hl">폭 25미터 이상의 도로인 경우만</b> 해당한다"고 정합니다. 단, 고속국도 · 자동차전용도로 · 지하도로는 이 폭 조건이 없습니다.</p><p>괄호 끝의 "이하 같다" 때문에 3) · 4)의 신설에도 같은 조건이 붙습니다.</p>`, '별표 3 제5호 1)')}`,
    auto: true, next: () => 'exec',
  };
  S.forest = {
    ph: 1, q: '임도 규모', ans: () => `${n3(num(A.fLen))}km${A.fPub === 'y' ? ', 공익용산지' : ''}`,
    html: () => `<div class="kicker">2단계 · 규모</div><h2>임도 노선은 얼마나 되나요?</h2><p class="lead">임도는 노선 총길이로 판단합니다.</p>
      <div class="fields">${field('fLen', '노선 총길이', '설치하는 임도 전체 길이', 'km')}${ynField('fPub', '공익용산지에서 하나요?', '「산지관리법」 제4조제1항제1호나목')}</div>
      ${note('임도는 제12호 나목', '<ul><li>노선 총길이 <b class="hl">8km 이상</b></li><li>공익용산지에서는 <b class="hl">4km 이상</b></li></ul><p>협의는 임도시설 설치 전에 요청합니다.</p>', '별표 3 제12호 나목, 「산림자원법」 제9조제1항')}`,
    valid: () => num(A.fLen) > 0 && A.fPub, next: () => 'pub',
  };
  S.exec = {
    ph: 0, q: '시행 형태', ans: () => EXEC[A.exec],
    html: () => `<div class="kicker">1단계 · 사업 성격</div><h2>누가, 어떤 절차로 시행하나요?</h2><p class="lead">대상 여부가 아니라 <b>협의를 언제 요청하는지</b>가 여기서 갈립니다.</p>
      <div class="opts">${opt('exec', 'mgr', '도로관리청이 시행', '국토관리청 · 시 · 군 등 도로관리청', '「도로법」 제23조')}${opt('exec', 'nonmgr', '관리청이 아닌 자가 시행', '공사 시행 허가를 받아 시행', '「도로법」 제36조')}${opt('exec', 'ucp', '도시 · 군계획시설사업', '실시계획 인가를 받아 시행', '「국토계획법」 제88조제2항')}</div>
      ${note('협의 요청 시기는 세 갈래', '<ul><li>도로관리청 시행: <b>도로구역 결정 전</b></li><li>관리청이 아닌 자: <b>공사 시행 허가 전</b></li><li>도시 · 군계획시설사업: <b>실시계획 인가 전</b></li></ul><p>세 경우 모두 "공사를 확정하는 행정처분 바로 전"입니다.</p>', '별표 3 제5호 협의 요청시기 가) · 나) · 다)')}`,
    auto: true, next: () => 'deem',
  };
  S.deem = {
    ph: 0, q: '인 · 허가 의제', ans: () => A.deem === 'y' ? '의제됨' + (A.deemName ? ' (' + A.deemName + ')' : '') : '아님',
    html: () => `<div class="kicker">1단계 · 사업 성격</div><h2>다른 사업을 승인받으면서 도로 인 · 허가가 함께 처리되나요?</h2><p class="lead">예: 산업단지나 도시개발사업 승인 안에 도로가 들어 있는 경우</p>
      <div class="fields">${ynField('deem', '다른 사업 승인으로 의제됨')}${A.deem === 'y' ? `<div class="field"><div class="t"><b>주된 사업</b><small>예: 산업단지계획 승인</small></div><input class="txt" data-f="deemName" value="${esc(A.deemName || '')}"></div>` : ''}</div>
      ${note('"의제"는 받은 것으로 본다는 뜻', '<p>큰 사업을 승인받으면 그 안의 다른 허가를 따로 받지 않아도 받은 것으로 처리합니다 (예: 「도로법」 제29조, 「국토계획법」 제92조). 이렇게 도로 허가를 따로 안 받아도 <b class="hl">도로가 제5호 규모면 환경영향평가 대상</b>이고, 협의는 주된 사업의 승인 전에 합니다.</p>', '별표 3 비고 1 가목')}`,
    valid: () => !!A.deem, next: () => 'pub',
  };
  S.pub = {
    ph: 0, q: '시행자 성격', ans: () => PUB[A.pub],
    html: () => `<div class="kicker">1단계 · 사업 성격</div><h2>시행자는 어떤 기관인가요?</h2><p class="lead">시 · 도 조례 환경영향평가를 할지 말지에 영향을 줍니다.</p>
      <div class="opts">${opt('pub', 'gov', '국가 · 지방자치단체', '국토관리청, 시 · 군 · 구 등')}${opt('pub', 'pi', '공공기관', '「공공기관의 운영에 관한 법률」 (도로공사, LH 등)')}${opt('pub', 'lpe', '지방공기업', '「지방공기업법」 (도시공사 등)')}${opt('pub', 'priv', '민간', '민간 사업자')}</div>
      ${note('공공 시행 + 소규모 대상이면 조례 평가는 빠집니다', '<p>국가 · 지자체 · 공공기관 · 지방공기업이 시행하는 사업이 <b class="hl">소규모 환경영향평가 대상이면 조례 평가를 하지 않습니다</b>. 도로는 공공 시행이 많아 자주 걸립니다.</p>', '환경영향평가법 제42조제1항 단서')}`,
    auto: true, next: () => A.type === 'forest' ? 'eia' : 'kind',
  };
  S.kind = {
    ph: 1, q: '사업 내용', ans: () => KIND[A.kind],
    html: () => `<div class="kicker">2단계 · 규모</div><h2>새로 만드나요, 넓히나요?</h2><p class="lead">비고 7의 정의대로 고르세요.</p>
      <div class="opts cols2">${opt('kind', 'new', '신설', '기존 노선을 바꾸거나 새 지역에 도로를 냄')}${opt('kind', 'ext', '확장', '기존 노선의 차로 수를 늘림')}${opt('kind', 'both', '신설 + 확장', '두 가지를 함께 함')}${opt('kind', 'wid', '폭만 넓힘', '차로 수는 그대로')}</div>
      ${note('신설과 확장의 뜻', '<p><b class="hl">신설</b> = 기존 노선을 변경하거나, 기존 노선이 없는 새 지역에 도로를 개설하는 것</p><p><b class="hl">확장</b> = 기존 노선의 차로 수를 늘리는 것. 그래서 <b>폭만 넓히는 것은 확장이 아닙니다.</b></p>', '별표 3 비고 7')}`,
    auto: true, next: () => A.kind === 'ext' ? 'ext' : A.kind === 'wid' ? 'b4' : 'new',
  };
  S.new = {
    ph: 1, q: '신설 길이', ans: () => A.split === 'unk' ? `${n3(num(A.nT))}km (구간 모름)` : `비도시 ${n3(num(A.nN))}km · 도시 ${n3(num(A.nU))}km`,
    html: () => {
      const unk = A.split === 'unk', U = num(A.nU);
      let h = `<div class="kicker">2단계 · 규모</div><h2>신설 구간은 몇 km인가요?</h2><p class="lead">도시지역과 비도시지역을 나눠 적어 주세요. 한쪽만 있으면 다른 쪽은 비워 둡니다.</p><div class="fields">`;
      if (unk) h += field('nT', '신설 길이 합계', '구간을 모를 때는 전체 길이만', 'km');
      else h += field('nN', '비도시지역 구간', '관리 · 농림 · 자연환경보전지역', 'km') + field('nU', '도시지역 구간', '주거 · 상업 · 공업 · 녹지지역', 'km');
      if (!unk && U > 0 && !special()) {
        h += ynField('w25', '도시지역 구간 폭이 25m 이상인가요?');
        if (A.w25 === 'n') h += ynField('l4', '왕복 4차로 이상인가요?', '도시 · 비도시에 걸치면 폭 25m 이상으로 봄');
      }
      h += `</div><p style="margin-top:12px"><button class="linkbtn" data-act="split">${unk ? '도시 · 비도시로 나눠서 적을게요' : '도시 · 비도시 구간을 모르겠어요'}</button></p>`;
      h += note('도시지역은 「국토계획법」 제6조제1호의 용도지역', '<p>용도지구가 아니라 <b class="hl">용도지역</b>으로 나눕니다. 도시지역은 주거 · 상업 · 공업 · <b>녹지</b>지역입니다. 녹지지역도 도시지역이라 폭 25m 조건이 붙습니다.</p><ul><li>국가 · 일반 · 도시첨단산업단지, 택지개발지구, 전원개발사업구역, 도시지역에 붙은 항만 · 어항구역 공유수면은 <b>도시지역으로 봅니다</b> (「국토계획법」 제42조제1항).</li><li>"비도시지역"은 법에 정의가 없어 도시지역이 아닌 나머지로 읽습니다.</li></ul>', '별표 3 제5호 1) · 4), 「국토계획법」 제6조 · 제36조 · 제42조');
      return h;
    },
    valid: () => (A.split === 'unk' ? num(A.nT) > 0 : (num(A.nN) + num(A.nU)) > 0) && (A.split === 'unk' || !(num(A.nU) > 0 && !special()) || A.w25 === 'y' || (A.w25 === 'n' && A.l4)),
    next: () => A.kind === 'both' ? 'ext' : 'b4',
  };
  S.ext = {
    ph: 1, q: '확장 길이', ans: () => `${n3(num(A.eL))}km${A.base2 === 'y' ? ', 기존 왕복 2차로 이상' : ', 기존 왕복 2차로 미만'}`,
    html: () => `<div class="kicker">2단계 · 규모</div><h2>확장 구간은 몇 km인가요?</h2><p class="lead">차로 수를 늘리는 구간의 길이입니다.</p>
      <div class="fields">${field('eL', '확장 길이', '차로 수가 늘어나는 구간', 'km')}${ynField('base2', '기존 도로가 왕복 2차로 이상인가요?')}</div>
      ${note('확장은 10km가 기준', '<p>제5호 2)는 <b class="hl">왕복 2차로 이상인 기존 도로</b>를 <b class="hl">10km 이상</b> 확장하는 사업입니다. 신설과 함께 하면 3) (신설 ÷ 4km) + (확장 ÷ 10km) ≥ 1로 봅니다.</p>', '별표 3 제5호 2) · 3)')}`,
    valid: () => num(A.eL) > 0 && !!A.base2, next: () => 'b4',
  };
  S.b4 = {
    ph: 1, q: '인접 사업 합산', ans: () => A.b4 === 'y' ? `있음 (신설 ${n3(num(A.b4n))} · 확장 ${n3(num(A.b4e))}km)` : '없음',
    html: () => `<div class="kicker">2단계 · 규모</div><h2>같은 사업자가 근처에서 하는 다른 도로사업이 있나요?</h2><p class="lead">사업을 나눠서 기준을 피하지 못하게 하는 규정입니다.</p>
      <div class="fields">${ynField('b4', '동일 영향권역의 같은 종류 사업')}${A.b4 === 'y' ? field('b4n', '그 사업의 신설 길이', '', 'km') + field('b4e', '그 사업의 확장 길이', '', 'km') : ''}</div>
      ${note('비고 4: 합쳐서 봅니다', '<p>같은 사업자가 동일 영향권역에서 같은 종류의 사업을 해서 <b class="hl">규모의 합이 평가 대상규모에 이르면, 그 사업 전체가 대상</b>입니다. 준공된 선형사업은 합산에서 뺍니다.</p>', '별표 3 비고 4')}`,
    valid: () => !!A.b4, next: () => 'eia',
  };
  S.eia = {
    ph: 2, q: '환경영향평가', ans: () => ({ yes: '대상', no: '대상 아님', check: '확인 필요' })[calcEIA().state],
    html: () => {
      const r = calcEIA();
      const head = r.state === 'yes' ? '환경영향평가 대상입니다' : r.state === 'check' ? '규모는 대상 수준인데, 도로 종류 확인이 필요합니다' : '환경영향평가 대상이 아닙니다';
      const tb = r.rows.length ? `<table class="calc"><tr><th>항목</th><th>계산</th><th style="text-align:right">수치</th><th>판정</th></tr>${r.rows.map(x => `<tr class="${x[2] >= 1 - 1e-9 ? 'hit' : ''}"><td>${x[0]}</td><td>${x[1]}</td><td class="n"><b>${n3(x[2])}</b></td><td>${x[2] >= 1 - 1e-9 ? tag('해당', 'y') : tag('미달', 'n')}</td></tr>`).join('')}</table>` : '<p class="lead">길이에 들어가는 구간이 없습니다.</p>';
      return `<div class="kicker">3단계 · 환경영향평가</div><h2>${head}</h2><p class="lead">${r.state === 'yes' ? `${r.forest ? '' : '별표 3 제5호 '}${r.which.join(', ')}에 해당합니다. 협의는 <b>${timing()}</b>에 요청합니다.` : `가장 큰 수치가 ${n3(r.idx)}로 1에 못 미칩니다. 다음으로 조례와 소규모 환경영향평가를 봅니다.`}</p>${tb}
        ${r.flags.map(f => note('이 부분은 확인하세요', `<p>${f}</p>`, '', 'warn')).join('')}
        ${note('수치가 1 이상이면 대상', '<ul><li>1) 4km 이상 신설 (도시지역은 폭 25m 이상만)</li><li>2) 왕복 2차로 이상 기존 도로 10km 이상 확장</li><li>3) (신설 ÷ 4km) + (확장 ÷ 10km) ≥ 1</li><li>4) 도시 · 비도시에 걸친 신설: (비도시 ÷ 4km) + (도시 ÷ 4km) ≥ 1, 왕복 4차로는 폭 25m 이상으로 봄</li></ul><p>규모는 <b>승인받으려는 사업의 규모</b>로 봅니다 (비고 2).</p>', '별표 3 제5호, 비고 2')}`;
    },
    valid: () => true, next: () => { const s = calcEIA().state; return s === 'yes' ? (A.type === 'hw' ? 'strat' : 'result') : 'ord'; },
  };
  S.strat = {
    ph: 2, q: '전략환경영향평가', ans: () => calcStrat(calcEIA()).t,
    html: () => `<div class="kicker">3단계 · 전략환경영향평가</div><h2>고속국도 타당성조사를 하는 공사인가요?</h2><p class="lead">전략환경영향평가는 사업이 아니라 <b>계획</b>을 평가하는 별도 분류입니다.</p>
      <div class="fields">${ynField('feas', '국가 · 지자체가 타당성조사를 실시', '「건설기술 진흥법 시행령」 제81조')}${field('cost', '총공사비', '', '억원')}</div>
      ${note('전략은 환경영향평가 다음 단계가 아닙니다', '<p>전략환경영향평가는 <b class="hl">계획을 세우는 행정기관</b>이 하고(법 제9조), 환경영향평가는 <b class="hl">사업자</b>가 합니다(법 제22조). 환경영향평가 규모인 도로는 계획 단계에서 전략, 승인 전에 환경영향평가를 각각 받습니다.</p><ul><li>고속국도: 타당성조사 대상 총공사비 500억원 이상 (별표 2 제2호 가목1))</li><li>그 밖의 도로: 별표 3 제5호 규모 이상이면 노선 선정 때 (마목2))</li></ul>', '환경영향평가법 제9조 · 제22조, 별표 2 제2호')}`,
    valid: () => !!A.feas, next: () => 'result',
  };
  S.ord = {
    ph: 3, q: '시 · 도 조례', ans: () => ({ y: `기준 있음 (${n3(num(A.ordLen))}km)`, n: '기준 없음', u: '모름' })[A.ord],
    html: () => {
      const r = calcEIA();
      return `<div class="kicker">4단계 · 시 · 도 조례</div><h2>사업지 시 · 도 조례에 도로 기준이 있나요?</h2><p class="lead">이 사업은 별표 3 기준의 <b>${n0(r.idx * 100)}%</b> 규모입니다.</p>
      <div class="opts">${opt('ord', 'y', '있어요', '조례의 도로 신설 기준을 적을게요')}${opt('ord', 'n', '없어요', '조례에 도로 항목이 없음')}${opt('ord', 'u', '모르겠어요', '나중에 확인')}</div>
      ${A.ord === 'y' ? `<div class="fields" style="margin-top:14px">${field('ordLen', '조례 기준 (신설 길이)', '조례 원문의 숫자', 'km')}</div>` : ''}
      ${note('국가 기준보다 작아도 조례로 평가할 수 있어요', `<p>시 · 도(또는 도 조례가 없는 인구 50만 이상 시)는 조례로 정한 사업에 환경영향평가를 하게 할 수 있습니다.</p><ul><li>별표 3 기준의 <b class="hl">50% 이상 100% 미만</b>인 사업 (시행령 제58조제1호)</li><li>50% 미만 또는 별표 3에 없는 사업은 시 · 도지사가 미리 장관과 협의한 범위만 (제58조제2호)</li></ul><p>비도시 신설이면 4km의 50%, 즉 <b>2km 이상 4km 미만</b>이 첫째 범위입니다.</p>`, '환경영향평가법 제42조, 시행령 제58조')}`;
    },
    auto: true, valid: () => A.ord && (A.ord !== 'y' || num(A.ordLen) > 0), next: () => 'smode',
  };
  S.smode = {
    ph: 3, q: '소규모 면적 확인', ans: () => ({ cad: '노선 도면으로 판정', man: '면적 입력으로 판정', skip: '나중에' })[A.smode],
    html: () => `<div class="kicker">4단계 · 소규모 환경영향평가</div><h2>사업노선 도면이 있나요?</h2><p class="lead">소규모 환경영향평가는 길이가 아니라 <b>용도지역 · 지역 · 지구별 사업계획 면적</b>으로 봅니다.</p>
      <div class="opts cols2">${opt('smode', 'cad', '도면이 있어요', '사업노선 dwg · dxf를 올리면 용도지역 · 지역 · 지구를 자동으로 조회합니다 (소규모 판정 탭으로 이동)')}${opt('smode', 'man', '도면 없이 면적만 적을게요', 'EIASS 협의서나 토지이용계획확인서에 나온 면적을 그대로 입력')}${opt('smode', 'skip', '나중에 할게요', '지금은 건너뛰기')}</div>
      ${note('소규모는 "환경영향평가가 아니면" 봅니다', '<p>보전용도지역에서 하는 개발사업 중 <b class="hl">환경영향평가 대상이 아닌 사업</b>이 소규모 대상입니다 (두 조건 모두). 별표 4에는 도로 전용 항목이 없어 용도지역별 면적으로 판단합니다.</p><ul><li>도시지역 6만㎡ (녹지 1만㎡), 보전관리 5천, 생산관리 7,500, 계획관리 1만, 농림 7,500, 자연환경보전 5천, 개발제한구역 5천㎡ 등</li><li>둘 이상 지역에 걸치면 (면적 ÷ 기준)의 합이 1 이상이면 대상 (비고 9)</li></ul>', '환경영향평가법 제43조, 시행령 별표 4')}`,
    auto: true, next: () => A.smode === 'cad' ? 'scad' : A.smode === 'man' ? 'sman' : 'result',
  };
  S.sman = {
    ph: 3, q: '면적 입력 판정', wide: true, ans: () => { const r = calcSmall(); return r.state === 'yes' ? `소규모 대상 (합 ${n3(r.sum)})` : r.state === 'ex' ? '제외 사업' : r.state === 'unk' ? '입력 없음' : `소규모 아님 (합 ${n3(r.sum)})`; },
    html: () => {
      if (SM.q1a === undefined && infraType()) SM.q1a = '4';
      return `<div class="kicker">4단계 · 소규모 환경영향평가 · 면적 입력</div><h2>지역 · 지구별 면적을 적어 주세요</h2><p class="lead">걸치는 곳만 적으면 오른쪽 판정이 바로 바뀝니다. 같은 입력이 <b>소규모 판정</b> 탭에도 그대로 들어갑니다.</p>
      <div class="sm-grid in-stage"><div>${window.SmallInput.form(SM)}</div><div class="sm-card sticky" id="wzRes">${window.SmallInput.result(SM).html}</div></div>`;
    },
    valid: () => true, next: () => 'result',
  };
  S.scad = {
    ph: 3, q: '도면 판정', ans: () => A.sop ? `${A.sop.bigoFinal} (면적 ${n2(A.sop.total)}㎡)` : '결과 없음',
    html: () => `<div class="kicker">4단계 · 소규모 환경영향평가 · 도면</div><h2>소규모 판정 탭에서 도면을 올려 주세요</h2><p class="lead">위쪽 <b>소규모 판정</b> 탭에서 사업노선 도면을 올리고 <b>지역 · 지구 조회 · 판정</b>을 누른 뒤, <b>이 결과로 계속</b>을 누르면 여기로 돌아옵니다.</p>
        <button type="button" class="btn pri" data-act="gocad">소규모 판정 탭 열기</button>
        <div class="cad-res ${A.sop ? 'got' : ''}" id="cadRes">${cadSummary()}</div>
        ${note('도면이 없으면', '<p>이전으로 돌아가 <b class="hl">도면 없이 면적만 적을게요</b>를 고르면 면적 입력만으로 판정합니다.</p>')}`,
    valid: () => !!A.sop, next: () => 'result',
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
      let big, sub = '';
      if (e.state === 'yes') { big = '환경영향평가 대상'; sub = `${e.forest ? '' : '별표 3 제5호 '}${e.which.join(', ')} · 협의: ${timing()}`; }
      else if (e.state === 'check') big = '환경영향평가 확인 필요';
      else if (small.state === 'yes') { big = '소규모 환경영향평가 대상'; sub = '환경영향평가 대상 아님 · 협의: 사업의 승인등 전'; }
      else if (small.state === 'ex') big = '소규모 환경영향평가 제외 사업';
      else if (small.state === 'unk') { big = '환경영향평가 대상 아님'; sub = '소규모는 면적 확인 전'; }
      else { big = '환경영향평가 · 소규모 모두 해당 없음'; sub = '시 · 도 조례 확인'; }
      if (ord && ord.st === 'yes') sub += (sub ? ' · ' : '') + '시 · 도 조례 환경영향평가 대상';
      const card = (no, t, tg, body, law) => `<div class="rcard"><h3><span class="no">${no}</span>${t} ${tg}</h3>${body}${law ? `<div class="law">근거: ${law}</div>` : ''}</div>`;
      let h = `<div class="kicker">결과</div><div class="verdict"><div class="lbl">종합 판정</div><div class="big">${st.yes ? '전략환경영향평가 대상 (계획 단계) · ' : ''}${big}</div>${sub ? `<div class="sub2">${sub}</div>` : ''}</div>`;
      h += card(1, '사업 성격', isLawRoad() ? tag('제5호 도로', 'y') : A.type === 'forest' ? tag('임도', 'm') : tag('확인 필요', 'c'),
        `<div class="line">${esc(ROADS[A.type][0])} (${ROADS[A.type][1]})${A.special && A.special !== 'none' ? ' · ' + (A.special === 'exp' ? '자동차전용도로' : '지하도로') : ''}${A.exec ? ' · ' + EXEC[A.exec] : ''} · ${PUB[A.pub] || '-'}${A.deem === 'y' ? ' · 인 · 허가 의제' : ''}</div>`, '별표 3 제5호 (「도로법」 제2조제1호, 「국토계획법」 제2조제13호)');
      const tb = e.rows.length ? `<table class="calc"><tr><th>항목</th><th>계산</th><th style="text-align:right">수치</th><th>판정</th></tr>${e.rows.map(x => `<tr class="${x[2] >= 1 - 1e-9 ? 'hit' : ''}"><td>${x[0]}</td><td>${x[1]}</td><td class="n"><b>${n3(x[2])}</b></td><td>${x[2] >= 1 - 1e-9 ? tag('해당', 'y') : tag('미달', 'n')}</td></tr>`).join('')}</table>` : '';
      h += card(2, '환경영향평가', e.state === 'yes' ? tag('대상', 'y') : e.state === 'check' ? tag('확인 필요', 'c') : tag('대상 아님', 'n'),
        tb + (e.state === 'yes' ? `<div class="line" style="margin-top:8px">협의 요청 시기: <b>${timing()}</b></div>` : ''), e.forest ? '별표 3 제12호 나목' : '별표 3 제5호 1)~4), 비고 2 · 4 · 7');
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
  function restart() { Object.keys(A).forEach(k => delete A[k]); Object.keys(SM).forEach(k => delete SM[k]); hist = []; cur = 'type'; draw(); if (tab === 'small') { $('#smForm').innerHTML = window.SmallInput.form(SM); smRes(); retBar(); } }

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
    cur = 'result';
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
  draw();
})();
