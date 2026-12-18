/* 소규모 환경영향평가 (별표 4) 면적 입력 판정: 도면 없이 지역·지구별 면적만으로 판정
 * 항목·기준·비고 계산 방식은 소규모 판정 도구(main.js)와 같게 맞춤. 겹침(비고 2)은 도면이 없으므로 사용자가 '합산용 면적'으로 넣는다. */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n0 = x => Math.round(+x || 0).toLocaleString('ko-KR');
  const n2 = x => (+x || 0).toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const n3 = x => (+x || 0).toFixed(3);
  const val = v => { const s = String(v == null ? '' : v).replace(/,/g, '').trim(); if (s === '') return null; const x = parseFloat(s); return isFinite(x) ? x : null; };

  // main.js ROWS와 같은 항목 (지도 색·자료 코드 제외)
  const G = {
    1: '「국토의 계획 및 이용에 관한 법률」 적용지역', 2: '「개발제한구역법」 적용지역', 3: '「자연환경보전법」 · 「야생생물법」 적용지역', 4: '「산지관리법」 적용지역',
    5: '「자연공원법」 적용지역', 6: '「습지보전법」 적용지역', 7: '「수도법」 · 「하천법」 · 「소하천정비법」 · 「지하수법」 적용지역', 8: '「초지법」 적용지역',
  };
  const ROWS = [
    { no: '1', sub: '가', name: '도시지역 중 녹지지역', min: 10000, needType: true },
    { no: '1', sub: '가', name: '도시지역 (녹지지역 외)', min: 60000, needType: true },
    { no: '1', sub: '나', name: '보전관리지역', min: 5000 },
    { no: '1', sub: '나', name: '생산관리지역', min: 7500 },
    { no: '1', sub: '나', name: '계획관리지역', min: 10000 },
    { no: '1', sub: '다', name: '농림지역', min: 7500 },
    { no: '1', sub: '라', name: '자연환경보전지역', min: 5000 },
    { no: '2', sub: '', name: '개발제한구역', min: 5000 },
    { no: '3', sub: '가', name: '생태 · 경관핵심보전구역', min: 5000 },
    { no: '3', sub: '가', name: '생태 · 경관완충보전구역', min: 7500 },
    { no: '3', sub: '가', name: '생태 · 경관전이보전구역', min: 10000 },
    { no: '3', sub: '나', name: '자연유보지역', min: 5000, manual: true },
    { no: '3', sub: '다', name: '야생생물 특별보호구역 · 보호구역', min: 5000 },
    { no: '4', sub: '가', name: '공익용산지', min: 10000 },
    { no: '4', sub: '나', name: '공익용산지 외의 산지 (임업용산지 · 준보전산지)', min: 30000 },
    { no: '5', sub: '가', name: '공원자연보존지구', min: 5000 },
    { no: '5', sub: '나', name: '공원자연환경지구 · 공원마을지구 · 공원문화유산지구', min: 7500 },
    { no: '6', sub: '가', name: '습지보호지역', min: 5000 },
    { no: '6', sub: '나', name: '습지주변관리지역', min: 7500 },
    { no: '6', sub: '다', name: '습지개선지역', min: 7500 },
    { no: '7', sub: '가', name: '광역상수도가 설치된 호소 경계면 상류 1km 이내', min: 7500, minHousing: 5000, manual: true },
    { no: '7', sub: '나', name: '하천구역', min: 10000 },
    { no: '7', sub: '다', name: '소하천구역', min: 7500 },
    { no: '7', sub: '라', name: '관리청이 시행하는 소하천정비사업', min: 7500, flag: 'qSmallRiver' },
    { no: '7', sub: '마', name: '지하수보전구역', min: 5000 },
    { no: '8', sub: '', name: '초지조성허가 신청 사업', min: 30000, flag: 'qGrass' },
  ];
  ROWS.forEach((r, i) => { r.i = i; });
  const lab = r => `${r.no}호${r.sub ? ' ' + r.sub + '목' : ''} ${r.name}`;
  const B4 = ['가. 산림사업 (산림자원법 시행령 제2조제2항 해당 사업)', '나. 사방사업', '다. 토양 개량 · 보전, 농지개량 사업 (농지법)', '라. 농업생산기반 개량사업 (수중 준설 제외)', '마. 도로에 공동구 · 하수관로 등 설치 사업', '바. 육상골재 채취 사업', '사. 자연재난 기능복원사업', '아. 계획관리지역 나지 3만㎡ 미만 창고 · 체육 · 주차 · 태양광', '자. 하천 친수지구 사업 (배출시설 없는 경우)', '차. 신규조림 · 재조림 · 식생복구 (탄소흡수원법)', '전략환경영향평가를 한 공장 건축 가능 지역 안 개별 공장 (비고 6)'];
  const Q1A = [['', '선택 안 함 (확인 필요)'], ['1', '1) 체육시설 설치사업'], ['2', '2) 골재채취 예정지 골재채취'], ['3', '3) 어항시설기본계획 개발사업'], ['4', '4) 기반시설 설치 · 정비 · 개량 (도시 · 군계획시설)'], ['5', '5) 지구단위계획에 따른 사업'], ['none', '5가지 사업 아님']];

  // ------------------------------------------------------------ 계산
  function calc(S) {
    const on = k => S[k] === true || S[k] === 'y';
    const a = i => val(S['a' + i]);
    const totalIn = val(S.total);
    const sum1 = ROWS.reduce((s, r, i) => s + (r.no === '1' ? (a(i) || 0) : 0), 0);
    const maxA = Math.max(0, ...ROWS.map((r, i) => a(i) || 0));
    const T = totalIn != null && totalIn > 0 ? totalIn : (sum1 > 0 ? sum1 : maxA);
    const Tsrc = totalIn != null && totalIn > 0 ? 'in' : sum1 > 0 ? 'sum1' : 'max';
    const t1 = S.q1a || '', type1 = /^[1-5]$/.test(t1);
    const housing = on('qHousing');
    // 본표
    const J = ROWS.map((r, i) => {
      const o = { r, area: a(i), min: r.minHousing && housing ? r.minHousing : r.min, status: '해당 없음' };
      if (r.flag) { const f = on(r.flag); o.area = f ? T : null; o.status = !f ? '해당 없음' : (T >= r.min ? '해당' : '비해당'); return o; }
      if (o.area == null || o.area <= 0) return o;
      o.status = o.area >= o.min ? '해당' : '비해당';
      if (r.needType && o.status === '해당') { if (t1 === 'none') o.status = '해당 없음'; else if (!t1) o.status = '사업 종류 확인'; }
      return o;
    });
    // 비고
    const exSel = S.b4 || '', forestOnly = on('b8only');
    const dev = val(S.b10), fe = dev && dev > 0 && T > 0 ? dev / T : 1, Tn = T * fe;
    const terms = [], skipped = [];
    let raw = 0;
    ROWS.forEach((r, i) => {
      if (r.flag) return;
      const v0 = a(i); if (v0 == null || v0 <= 0) return;
      if (r.no === '4' && !forestOnly) { skipped.push(lab(r) + ' (비고 8)'); return; }
      if (r.needType && !type1) { skipped.push(lab(r) + ' (1호 가목 사업 종류)'); return; }
      const sv = val(S['s' + i]);
      const v = sv != null ? sv : v0;
      raw += v;
      const area = r.manual ? v : v * fe;
      if (area > 0) terms.push({ label: lab(r) + (sv != null ? ' (겹침 뺀 값)' : ''), area, min: r.minHousing && housing ? r.minHousing : r.min });
    });
    const sum = terms.reduce((s, t) => s + t.area / t.min, 0);
    const in1 = ROWS.some((r, i) => r.no === '1' && r.sub !== '가' && (a(i) || 0) > 0);
    const b7 = val(S.b7), b11 = val(S.b11), b11b = val(S.b11b);
    const hit7 = in1 && b7 != null && b7 >= 5000;
    const main = terms.slice().sort((x, y) => y.area - x.area)[0] || null;
    const hit11 = !!(b11 && b11 > 0 && main && b11 + Tn >= main.min && Tn >= main.min * 0.3);
    const hit11b = !!(b11b && b11b > 0 && main && b11b + Tn >= main.min);
    const hitR = on('qSmallRiver') && T >= 7500, hitG = on('qGrass') && T >= 30000;
    const final = exSel ? '제외' : (sum >= 1 - 1e-9 || hit7 || hit11 || hit11b || hitR || hitG) ? '대상' : '대상 아님';
    const warns = [];
    if (totalIn != null && totalIn > 0 && raw > totalIn + 0.5) warns.push(`합산에 넣은 면적 합 ${n2(raw)}㎡가 사업계획 면적 ${n2(totalIn)}㎡보다 큽니다. 겹치는 땅을 두 번 넣었을 수 있으니 '합산용 면적'에 겹침을 뺀 값을 넣으세요 (비고 2).`);
    if (totalIn != null && totalIn > 0 && sum1 > 0 && Math.abs(sum1 - totalIn) > 1) warns.push(`용도지역(1호) 면적 합 ${n2(sum1)}㎡가 사업계획 면적 ${n2(totalIn)}㎡와 다릅니다. 용도지역은 보통 사업지구 전체를 나눠 가지므로 합이 같아야 합니다.`);
    if (ROWS.some((r, i) => r.needType && (a(i) || 0) > 0) && !t1) warns.push('도시지역 면적이 있는데 1호 가목 사업 종류를 고르지 않았습니다. 도로를 도시 · 군계획시설로 하면 "4) 기반시설"을 고르세요.');
    const hits = J.filter(o => o.status === '해당');
    return { T, Tsrc, J, hits, terms, sum, final, skipped, warns, hit7, hit11, hit11b, hitR, hitG, b7, b11, b11b, dev, Tn, ex: exSel, forestOnly, type1, in1, main,
      // 도로사업 판단으로 넘길 모양 (도면 판정 결과와 같게)
      out: { mode: 'input', total: T, bigoFinal: final, bigoSum: sum, terms: terms.map(t => ({ label: t.label, area: t.area, min: t.min })) } };
  }

  // ------------------------------------------------------------ 입력 화면
  function form(S) {
    const inp = (k, ph) => `<input inputmode="decimal" data-s="${k}" value="${esc(S[k] ?? '')}" placeholder="${ph || ''}">`;
    const chk = (k, t, sub) => `<label class="sm-chk"><input type="checkbox" data-s="${k}" ${S[k] ? 'checked' : ''}><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
    let h = `<div class="sm-top">
      <div class="sm-f"><div class="t"><b>사업계획 면적</b><small>비우면 용도지역(1호) 면적 합으로 봅니다</small></div><div class="num">${inp('total', '0')}<span>㎡</span></div></div>
      <div class="sm-f"><div class="t"><b>1호 가목 사업 종류</b><small>도시지역 기준은 이 5가지 사업일 때만 적용</small></div><select class="txt" data-s="q1a">${Q1A.map(o => `<option value="${o[0]}" ${String(S.q1a || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
    </div>`;
    h += `<div class="sm-head"><span>지역 · 지구</span><span>기준</span><span>면적</span><span>합산용 면적 <i>겹침 뺀 값 · 선택</i></span></div>`;
    let last = null;
    ROWS.forEach((r, i) => {
      if (r.no !== last) {
        if (last !== null) h += '</div></details>';
        last = r.no;
        const has = ROWS.some((q, j) => q.no === r.no && (S['a' + j] || (q.flag && S[q.flag])));
        h += `<details class="sm-grp" ${['1', '2', '4', '7'].includes(r.no) || has ? 'open' : ''}><summary><b>${r.no}호</b> ${G[r.no]}</summary><div class="sm-rows">`;
      }
      const tagS = r.sub ? `<em>${r.sub}목</em>` : '';
      if (r.flag) { h += `<div class="sm-row flag">${chk(r.flag, `${tagS}${esc(r.name)}`, `사업계획 면적 전체로 ${n0(r.min)}㎡와 비교`)}</div>`; return; }
      h += `<div class="sm-row"><div class="nm">${tagS}${esc(r.name)}${r.manual ? '<small>자동 조회 안 되는 항목</small>' : ''}</div><div class="mn">${n0(r.minHousing && S.qHousing ? r.minHousing : r.min)}</div><div class="num">${inp('a' + i, '-')}<span>㎡</span></div><div class="num sub">${inp('s' + i, '= 면적')}<span>㎡</span></div></div>`;
    });
    h += '</div></details>';
    h += `<details class="sm-grp" ${S.b8only || S.b4 || S.b7 || S.b10 || S.b11 || S.b11b || S.qHousing ? 'open' : ''}><summary><b>비고</b> 합산 · 제외 · 누적</summary><div class="sm-rows">
      ${chk('b8only', '비고 8 · 산지전용허가 · 산지일시사용허가 · 토석채취허가만 받아 시행', '체크하지 않으면 다른 법률 허가와 함께 시행으로 보고 4호(산지)를 합산에서 뺍니다')}
      ${chk('qHousing', '7호 가목 · 공동주택(아파트 · 연립 · 다세대) 사업', '7호 가목 기준을 7,500㎡에서 5,000㎡로 낮춥니다')}
      <div class="sm-f"><div class="t"><b>비고 4 · 6 · 제외 사업</b></div><select class="txt" data-s="b4"><option value="">해당 없음</option>${B4.map(o => `<option ${S.b4 === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>
      <div class="sm-f"><div class="t"><b>비고 7 · 가축분뇨 배출 · 처리시설 면적</b></div><div class="num">${inp('b7', '-')}<span>㎡</span></div></div>
      <div class="sm-f"><div class="t"><b>비고 10 · 실제 개발 면적</b><small>수목원 · 자연휴양림 · 산림욕장 · 치유의 숲 · 숲속야영장 등</small></div><div class="num">${inp('b10', '-')}<span>㎡</span></div></div>
      <div class="sm-f"><div class="t"><b>비고 11 · 10년 이내 50m 이내 기존 승인 면적</b></div><div class="num">${inp('b11', '-')}<span>㎡</span></div></div>
      <div class="sm-f"><div class="t"><b>비고 11의2 · 50m 이내 승인 신청 중인 면적</b></div><div class="num">${inp('b11b', '-')}<span>㎡</span></div></div>
    </div></details>`;
    return `<div class="sm-form">${h}</div>`;
  }

  // ------------------------------------------------------------ 결과 화면
  function result(S) {
    const R = calc(S);
    const any = R.terms.length || R.hits.length || R.hitR || R.hitG;
    const cls = R.final === '대상' ? 'yes' : R.final === '제외' ? 'ex' : 'no';
    let h = `<div class="sm-verdict ${cls}"><div class="lbl">비고 반영 판정</div><div class="big">${R.final === '대상' ? '소규모 환경영향평가 대상' : R.final === '제외' ? '소규모 제외 사업' : any ? '소규모 환경영향평가 대상 아님' : '면적을 넣어 주세요'}</div>
      <div class="sub2">${R.final === '제외' ? esc(R.ex) : `비고 9 합 <b>${n3(R.sum)}</b> ${R.sum >= 1 - 1e-9 ? '(1 이상)' : '(1 미만)'} · 사업계획 면적 ${n2(R.T)}㎡${R.Tsrc === 'sum1' ? ' (용도지역 합)' : R.Tsrc === 'max' ? ' (입력 면적 중 최대)' : ''}`}</div></div>`;
    h += `<div class="sm-h">본표 판정 <small>항목마다 기준 면적과 비교</small></div>`;
    h += R.hits.length ? `<div class="chips">${R.hits.map(o => `<span class="chip hit">${esc(lab(o.r))} <b>${n2(o.area)}㎡</b> / ${n0(o.min)}㎡</span>`).join('')}</div>` : '<div class="sm-none">기준 면적을 넘는 항목 없음</div>';
    const chk = R.J.filter(o => o.status === '사업 종류 확인');
    if (chk.length) h += `<div class="sm-none warn">${chk.map(o => esc(lab(o.r))).join(', ')}: 기준 이상이지만 1호 가목 사업 종류를 골라야 판정됩니다</div>`;
    h += `<div class="sm-h">비고 9 합산 <small>(면적 ÷ 기준)의 합이 1 이상이면 대상</small></div>`;
    h += `<table class="calc"><tr><th>지역 · 지구</th><th style="text-align:right">면적(㎡)</th><th style="text-align:right">기준(㎡)</th><th style="text-align:right">면적 ÷ 기준</th></tr>${R.terms.map(t => `<tr class="${t.area >= t.min ? 'hit' : ''}"><td>${esc(t.label)}</td><td class="n">${n2(t.area)}</td><td class="n">${n0(t.min)}</td><td class="n">${n3(t.area / t.min)}</td></tr>`).join('') || '<tr><td colspan="4" class="sm-none">합산할 면적 없음</td></tr>'}${R.terms.length ? `<tr class="sum"><td colspan="3" style="text-align:right">합</td><td class="n"><b>${n3(R.sum)}</b></td></tr>` : ''}</table>`;
    if (R.skipped.length) h += `<div class="sm-skip">합산에서 뺀 항목: ${R.skipped.map(esc).join(', ')}</div>`;
    const ex = [];
    if (R.hit7) ex.push(`비고 7 가축분뇨 시설 ${n2(R.b7)}㎡ (1호 나~라목 지역) → 대상`);
    if (R.b11) ex.push(`비고 11 기존 ${n2(R.b11)}㎡ + 이번 ${n2(R.Tn)}㎡ → ${R.hit11 ? '대상' : '해당 없음'} (합이 기준 이상이고 이번 면적이 기준의 30% 이상)`);
    if (R.b11b) ex.push(`비고 11의2 신청 중 ${n2(R.b11b)}㎡ + 이번 ${n2(R.Tn)}㎡ → ${R.hit11b ? '대상' : '해당 없음'}`);
    if (R.hitR) ex.push('7호 라목 소하천정비사업 → 대상'); if (R.hitG) ex.push('8호 초지조성 → 대상');
    if (R.dev) ex.push(`비고 10 실제 개발 면적 ${n2(R.dev)}㎡ 기준으로 같은 비율로 줄여 계산`);
    if (ex.length) h += `<ul class="sm-ex">${ex.map(x => `<li>${x}</li>`).join('')}</ul>`;
    if (R.warns.length) h += `<div class="note warn"><div class="h">입력 확인</div><ul>${R.warns.map(x => `<li>${x}</li>`).join('')}</ul></div>`;
    h += `<div class="note"><div class="h">겹치는 땅은 한 번만 셉니다 (비고 2)</div><ul>
      <li>예: 계획관리지역 8,000㎡ 중 3,000㎡가 개발제한구역이면, 계획관리지역의 <b class="hl">합산용 면적</b>에 5,000을 넣습니다.</li>
      <li>1호(용도지역)와 2 · 3 · 5~8호가 겹치면 1호에서 빼고, 같은 쪽끼리 겹치면 기준이 작은 항목에 넣습니다.</li>
      <li>합산용 면적을 비우면 입력한 면적 그대로 더합니다. 4호(산지)는 비고 8에 체크해야 넣습니다.</li></ul><span class="src">근거: 환경영향평가법 시행령 별표 4 비고 2 · 8 · 9</span></div>`;
    return { html: h, R };
  }

  window.SmallInput = { ROWS, calc, form, result };
})();
