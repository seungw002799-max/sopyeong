/* 소규모 환경영향평가 대상 판정 (환경영향평가법 시행령 별표 4)
 * 사업지구 도면을 올리면 별표 4 각 항목의 지역·지구와 겹치는 면적을 계산하고, 항목별 최소 대상면적과 비교한다.
 * 1차: 비고(중복 적용, 합산식, 제외 사업 등)는 반영하지 않음.
 * 자료: 환경공간정보서비스(기후에너지환경부) 토지이용규제 지역·지구도 WFS (중계 서버 경유), 브이월드 2D데이터(JSONP).
 * 도면 읽기·좌표계 후보·도형 생성은 생태자연도 도구와 같은 cad.js / backend.js 사용. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => (Number(n) || 0).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt0 = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
  const PROXY = /\.pages\.dev$/.test(location.hostname) ? location.origin + '/px?url=' : 'https://ecozm-proxy.seungw002799.workers.dev/?url=';   // Cloudflare(사내 IP 제한)에서는 같은 주소의 중계 사용
  const EGIS = 'https://api.mcee.go.kr/geoserver/ows';
  proj4.defs('EPSG:5186', '+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs');
  ol.proj.proj4.register(proj4);

  // ------------------------------------------------------------ 설정 (생태자연도 도구와 같은 주소라 같은 저장값 사용)
  // 도로사업 판단 화면(road.html) 안에 끼워 넣을 때: ?embed=1 (상단 바 숨김), ?q1a=4 (1호 가목 사업 종류 미리 선택)
  const QS = new URLSearchParams(location.search);
  if (QS.get('embed')) document.documentElement.classList.add('embed');
  const cfg = (() => { try { return JSON.parse(localStorage.getItem('ecoCfg') || '{}') || {}; } catch (e) { return {}; } })();
  const vkey = () => String(cfg.vworldKey || '').replace(/[^0-9A-Za-z-]/g, '').toUpperCase();
  function saveKey(v) { cfg.vworldKey = String(v || '').replace(/[^0-9A-Za-z-]/g, '').toUpperCase(); try { const c = JSON.parse(localStorage.getItem('ecoCfg') || '{}') || {}; c.vworldKey = cfg.vworldKey; localStorage.setItem('ecoCfg', JSON.stringify(c)); } catch (e) { /* 무시 */ } }

  function toast(t, kind) { const el = $('#toast'); el.textContent = t; el.className = 'toast ' + (kind || ''); el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, kind === 'error' ? 7000 : 4000); }

  // ------------------------------------------------------------ 별표 4 항목
  // src: 환경공간정보 레이어(typeName), code: LADRE_NO 안의 지역·지구 코드로 다시 거름, vw: 브이월드 2D데이터
  const ROWS = [
    { no: '1', sub: '가', g: '「국토의 계획 및 이용에 관한 법률」 적용지역', name: '도시지역 중 녹지지역', min: 10000, src: ['K36UQA001'], codeRe: /^UQA4/, needType: true, col: '#A8D08D' },
    { no: '1', sub: '가', name: '도시지역 (녹지지역 외)', min: 60000, src: ['K36UQA001'], minus: 0, needType: true, col: '#F4B183' },
    { no: '1', sub: '나', name: '보전관리지역', min: 5000, src: ['K40UQB001'], code: 'UQB300', col: '#7FBF5F' },
    { no: '1', sub: '나', name: '생산관리지역', min: 7500, src: ['K40UQB001'], code: 'UQB200', col: '#B5D96A' },
    { no: '1', sub: '나', name: '계획관리지역', min: 10000, src: ['K40UQB001'], code: 'UQB100', col: '#F2C75C' },
    { no: '1', sub: '다', name: '농림지역', min: 7500, src: ['K41UQC001'], col: '#9BD48E' },
    { no: '1', sub: '라', name: '자연환경보전지역', min: 5000, src: ['K42UQD001'], col: '#4FA7C9' },
    { no: '2', sub: '', g: '「개발제한구역법」 적용지역', name: '개발제한구역', min: 5000, src: ['K17UDV100'], col: '#8FD3E8' },
    { no: '3', sub: '가', g: '「자연환경보전법」·「야생생물법」 적용지역', name: '생태·경관핵심보전구역', min: 5000, src: ['L06UMC510'], col: '#2E7D32' },
    { no: '3', sub: '가', name: '생태·경관완충보전구역', min: 7500, src: ['L07UMC520'], col: '#66BB6A' },
    { no: '3', sub: '가', name: '생태·경관전이보전구역', min: 10000, src: ['L08UMC530'], col: '#A5D6A7' },
    { no: '3', sub: '나', name: '자연유보지역', min: 5000, manual: true, inp: 'mNat', col: '#999' },
    { no: '3', sub: '다', name: '야생생물 특별보호구역·보호구역', min: 5000, src: ['K03UMS100'], vw: ['LT_C_UM221'], col: '#C62828' },
    { no: '4', sub: '가', g: '「산지관리법」 적용지역', name: '공익용산지', min: 10000, src: ['K28UFM120'], col: '#558B2F' },
    { no: '4', sub: '나', name: '공익용산지 외의 산지 (임업용산지·준보전산지)', min: 30000, src: ['K27UFM110'], add: true, col: '#8D6E63' },
    { no: '5', sub: '가', g: '「자연공원법」 적용지역', name: '공원자연보존지구', min: 5000, src: ['L02UMB100'], col: '#1B5E20' },
    { no: '5', sub: '나', name: '공원자연환경지구·공원마을지구·공원문화유산지구', min: 7500, src: ['L03UMB200', 'L05UMB400', 'L04UMB500'], col: '#81C784' },
    { no: '6', sub: '가', g: '「습지보전법」 적용지역', name: '습지보호지역', min: 5000, src: ['K13UMQ100'], vw: ['LT_C_WGISARWET'], col: '#00838F' },
    { no: '6', sub: '나', name: '습지주변관리지역', min: 7500, src: ['K14UMQ200'], col: '#4DB6AC' },
    { no: '6', sub: '다', name: '습지개선지역', min: 7500, src: ['K15UMQ300'], col: '#80CBC4' },
    { no: '7', sub: '가', g: '「수도법」·「하천법」·「소하천정비법」·「지하수법」 적용지역', name: '광역상수도가 설치된 호소 경계면 상류 1km 이내', min: 7500, minHousing: 5000, manual: true, inp: 'mWater', col: '#999' },
    { no: '7', sub: '나', name: '하천구역', min: 10000, src: ['K31UJB100'], col: '#1E88E5' },
    { no: '7', sub: '다', name: '소하천구역', min: 7500, src: ['K33UJC100'], col: '#64B5F6' },
    { no: '7', sub: '라', name: '관리청이 시행하는 소하천정비사업', min: 7500, flag: 'qSmallRiver', whole: true, col: '#999' },
    { no: '7', sub: '마', name: '지하수보전구역', min: 5000, src: ['K34UJE100'], col: '#3949AB' },
    { no: '8', sub: '', g: '「초지법」 적용지역', name: '초지조성허가 신청', min: 30000, flag: 'qGrass', whole: true, col: '#999' },
  ];
  ROWS.forEach((r, i) => { r.i = i; });
  const REF = { name: '참고', src: [] };

  // ------------------------------------------------------------ 지도
  const srcSite = new ol.source.Vector(), srcZone = new ol.source.Vector(), srcJoin = new ol.source.Vector();
  const baseLayer = new ol.layer.Tile({ zIndex: 0 });
  function setBase() {
    const k = vkey();
    baseLayer.setSource(k ? new ol.source.XYZ({ url: `https://api.vworld.kr/req/wmts/1.0.0/${k}/white/{z}/{y}/{x}.png`, crossOrigin: 'anonymous', minZoom: 6, maxZoom: 19 }) : new ol.source.OSM());
  }
  setBase();
  const zoneStyle = f => { const r = ROWS[f.get('ri')]; const c = r ? r.col : '#bbb'; const n = parseInt(c.slice(1), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; return new ol.style.Style({ fill: new ol.style.Fill({ color: `rgba(${rgb},0.38)` }), stroke: new ol.style.Stroke({ color: c, width: 1 }) }); };
  const map = new ol.Map({ target: 'map', layers: [baseLayer,
    new ol.layer.VectorImage({ source: srcZone, style: zoneStyle, zIndex: 2 }),
    new ol.layer.Vector({ source: srcJoin, zIndex: 3.5, style: f => f.get('k') === 'fill' ? new ol.style.Style({ fill: new ol.style.Fill({ color: 'rgba(255,140,0,0.35)' }), stroke: new ol.style.Stroke({ color: '#FF8C00', width: 1 }) }) : new ol.style.Style({ stroke: new ol.style.Stroke({ color: '#0066FF', width: 3, lineDash: [6, 4] }) }) }),
    new ol.layer.Vector({ source: srcSite, zIndex: 3, style: new ol.style.Style({ stroke: new ol.style.Stroke({ color: '#E00000', width: 2.5 }), fill: new ol.style.Fill({ color: 'rgba(224,0,0,0.04)' }) }) })],
  view: new ol.View({ center: ol.proj.fromLonLat([127.8, 36.3]), zoom: 7 }) });
  const legendEl = document.createElement('div'); legendEl.className = 'legend'; legendEl.hidden = true; $('#map').appendChild(legendEl);
  const gj = new ol.format.GeoJSON();
  const read5186 = g => gj.readFeature({ type: 'Feature', geometry: g, properties: {} }, { dataProjection: 'EPSG:5186', featureProjection: 'EPSG:3857' });

  // ------------------------------------------------------------ 도면 올리기 (cad.js / backend.js)
  const sites = [];
  let seq = 0;
  function autoLayers(layers) {
    const re = /경계|구역|부지|지구|노선|계획|사업|용지|boundary|limit|site/i;
    let any = false;
    layers.forEach(l => { l.checked = l.closed > 0 && re.test(l.name); if (l.checked) any = true; });
    // 닫힌 선이 없으면 (끊긴 경계선 도면) 이름이 맞는 선 레이어 -> 닫힌 선 레이어 -> 선 레이어가 하나뿐이면 그것
  const hasLine = l => Object.keys(l.types || {}).some(t => t !== 'Point');
  if (!any) layers.forEach(l => { l.checked = hasLine(l) && re.test(l.name); if (l.checked) any = true; });
  if (!any) layers.forEach(l => { l.checked = l.closed > 0; if (l.checked) any = true; });
  if (!any) { const ls = layers.filter(hasLine); if (ls.length === 1) ls[0].checked = true; }
  }
  async function jsonp(url) {
    let err;
    for (let k = 0; k < 3; k++) {
      try { return await jsonp1(url); } catch (e) { err = e; await new Promise(r => setTimeout(r, 800 * (k + 1))); }
    }
    throw err;
  }
  function jsonp1(url) {
    return new Promise((ok, no) => {
      const cb = 'vw_' + Math.random().toString(36).slice(2), s = document.createElement('script');
      const tm = setTimeout(() => { done(); no(new Error('시간 초과')); }, 30000);
      const done = () => { clearTimeout(tm); delete window[cb]; s.remove(); };
      window[cb] = d => { done(); ok(d); };
      s.onerror = () => { done(); no(new Error('브이월드 서버 응답 없음 (잠시 후 다시 판정을 눌러 주세요)')); };
      s.src = url + '&callback=' + cb; document.head.appendChild(s);
    });
  }
  const VW = () => `key=${vkey()}&domain=${encodeURIComponent(location.origin)}`;
  // 좌표계: 우선순위 후보부터, 가운데 점이 육지(시군구 안)인 첫 후보
  async function pickCrs(cands) {
    if (!vkey()) return 0;
    for (let i = 0; i < Math.min(cands.length, 6); i++) {
      const c = cands[i];
      try {
        const j = await jsonp(`https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LT_C_ADSIGG_INFO&format=json&size=1&page=1&geometry=false&attribute=true&crs=EPSG:4326&geomFilter=POINT(${c.lon} ${c.lat})&${VW()}`);
        if (j.response && j.response.status === 'OK') { c.sgg = j.response.result.featureCollection.features[0].properties.full_nm; return i; }
      } catch (e) { /* 다음 후보 */ }
    }
    return 0;
  }
  async function addFile(file) {
    const s = { id: ++seq, name: file.name, busy: '도면 읽는 중...' };
    sites.push(s); renderSites();
    try {
      const j = await EcoBackend.upload(file.name, file);
      s.fileId = j.fileId;
      s.layers = (j.layers || []).map(l => ({ name: l.name, count: l.count, closed: l.closed || 0, types: l.types, checked: false }));
      autoLayers(s.layers);
      const total = s.layers.reduce((a, l) => a + l.count, 0);
      s.outline = total > 3000; s.gap = 5;   // 선이 아주 많은 도면만 외곽선 모드 (그 밖에는 끊긴 선 자동 연결)
      if (s.outline) s.layers.forEach(l => { l.checked = Object.keys(l.types || {}).some(t => t !== 'Point'); });
      await rebuild(s, false);
    } catch (e) { s.busy = ''; s.error = e.message; renderSites(); toast(file.name + ': ' + e.message, 'error'); }
  }
  async function rebuild(s, keepCrs) {
    const names = s.layers.filter(l => l.checked).map(l => l.name);
    s.error = '';
    if (!names.length) { s.busy = ''; s.error = '선택된 레이어가 없습니다.'; s.geometry = null; draw(); renderSites(); return; }
    try {
      await new Promise(r => setTimeout(r, 10));
      if (!keepCrs) {
        s.busy = '좌표계 판정 중...'; renderSites();
        const c = EcoBackend.crsCandidates(s.fileId, names, { outline: s.outline, gap: s.gap, holes: s.holes !== false, join: s.join !== false });
        s.cands = c.candidates || [];
        if (!s.cands.length) throw new Error('좌표계 후보를 찾지 못했습니다. 도면 좌표를 확인하세요.');
        s.crsIdx = await pickCrs(s.cands);
      }
      s.busy = '도형 만드는 중...'; renderSites();
      await new Promise(r => setTimeout(r, 10));
      const c = s.cands[s.crsIdx];
      const r = EcoBackend.buildSite(s.fileId, names, c.key, c.scale == null ? 1 : c.scale, { outline: s.outline, gap: s.gap, holes: s.holes !== false, join: s.join !== false });
      s.geometry = r.geometry; s.area = r.area; s.holeInfo = r.holes; s.joinInfo = r.join || null; s.busy = '';
      draw(true); renderSites();
    } catch (e) { s.busy = ''; s.error = e.message; s.geometry = null; draw(); renderSites(); toast(e.message, 'error'); }
  }
  function draw(fit) {
    srcSite.clear(); srcJoin.clear();
    sites.filter(s => s.geometry).forEach(s => { srcSite.addFeature(read5186(s.geometry)); const ji = s.joinInfo; if (ji && ji.fill) { const f = read5186(ji.fill); f.set('k', 'fill'); srcJoin.addFeature(f); } if (ji && ji.lines && ji.n) srcJoin.addFeature(read5186(ji.lines)); });
    $('#btnRun').disabled = !sites.some(s => s.geometry);
    const tot = sites.filter(s => s.geometry).reduce((a, s) => a + (s.area || 0), 0);
    $('#siteSum').hidden = !tot; $('#siteSum').textContent = '도면 면적 ' + fmt(tot) + '㎡';
    if (fit && srcSite.getFeatures().length) map.getView().fit(srcSite.getExtent(), { padding: [50, 50, 50, 50], maxZoom: 18, duration: 250 });
    state = null; $('#result').hidden = true; $('#empty').hidden = false; srcZone.clear(); legendEl.hidden = true; $('#msg').hidden = true;
  }
  // 끊긴 선 자동 연결 안내: 몇 곳을 이었는지, 긴 연결(5m 이상)은 길이까지, 못 닫혀 틈 메우기로 채운 면적
  function joinNote(s) {
    const ji = s.joinInfo; if (!ji) return '';
    if (ji.skipped) return '<div class="hole">선이 너무 많아 끊긴 선 자동 연결은 건너뜀 · 경계선 레이어만 골라 주세요</div>';
    if (!ji.n && !ji.fillArea) return '';
    const long = (ji.lens || []).filter(l => l >= 5).sort((a, b) => b - a);
    let t = '끊긴 곳 ' + ji.n + '곳 자동 연결 (지도에 파란 점선)';
    if (long.length) t += '<br>5m 넘게 이은 곳 ' + long.length + '곳 · 가장 긴 곳 ' + fmt(long[0]) + 'm';
    if (ji.fillArea > 0) t += '<br>선으로 못 닫힌 곳 ' + fmt(ji.fillArea) + '㎡는 틈 메우기로 채움 (주황)';
    return '<div class="hole">' + t + '<br>도면과 다르면 레이어를 다시 고르거나 아래에서 끄세요</div>';
  }
  function renderSites() {
    $('#siteBox').innerHTML = sites.map(s => {
      const cs = (s.cands || []).map((c, i) => `<option value="${i}" ${i === s.crsIdx ? 'selected' : ''}>${esc(c.label)}${c.sgg ? ' · ' + esc(c.sgg) : ''}</option>`).join('');
      const ly = (s.layers || []).map((l, i) => `<label><input type="checkbox" data-sid="${s.id}" data-li="${i}" ${l.checked ? 'checked' : ''}><span>${esc(l.name || '(이름 없음)')}</span><span class="cnt">${l.count}개 · 닫힘 ${l.closed}</span></label>`).join('');
      const sgg = s.cands && s.cands[s.crsIdx] && s.cands[s.crsIdx].sgg;
      return `<div class="site"><div class="row"><span class="nm">${esc(s.name)}</span><button class="x" data-del="${s.id}" type="button">삭제</button></div>
        ${s.busy ? `<div class="busy">${esc(s.busy)}</div>` : ''}${s.error ? `<div class="err">${esc(s.error)}</div>` : ''}
        ${s.geometry ? `<div class="area">${fmt(s.area)}<small>㎡</small></div>${s.holeInfo ? `<div class="hole">안쪽 제외 영역 ${s.holeInfo.n}개 · ${fmt(s.holeInfo.area)}㎡ 뺌</div>` : ''}${joinNote(s)}${sgg ? `<div class="hint">${esc(sgg)}</div>` : ''}` : ''}
        ${cs ? `<div class="lbl">좌표계</div><select data-crs="${s.id}">${cs}</select>` : ''}
        ${ly ? `<details><summary>레이어 (${s.layers.filter(l => l.checked).length} / ${s.layers.length} 선택)</summary><div class="lyr">${ly}</div>
          <label class="check"><input type="checkbox" data-join="${s.id}" ${s.join !== false ? 'checked' : ''}><span>끊긴 선 자동 연결</span></label>
          <label class="check"><input type="checkbox" data-outline="${s.id}" ${s.outline ? 'checked' : ''}><span>외곽선으로 합치기 (선이 많은 도면)</span></label>
          <label class="check"><input type="checkbox" data-holes="${s.id}" ${s.holes !== false ? 'checked' : ''}><span>안쪽 닫힌 선은 빼기 (가운데 제외 구역)</span></label></details>` : ''}</div>`;
    }).join('') + (sites.length > 1 ? '<div class="hint" style="margin-top:8px">여러 도면은 합쳐서 하나의 사업계획 면적으로 봅니다</div>' : '');
  }
  $('#siteBox').addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.crs) { const s = sites.find(x => x.id == t.dataset.crs); s.crsIdx = Number(t.value); rebuild(s, true); }
    else if (t.dataset.li != null) { const s = sites.find(x => x.id == t.dataset.sid); s.layers[Number(t.dataset.li)].checked = t.checked; rebuild(s, false); }
    else if (t.dataset.outline) { const s = sites.find(x => x.id == t.dataset.outline); s.outline = t.checked; rebuild(s, false); }
    else if (t.dataset.join) { const s = sites.find(x => x.id == t.dataset.join); s.join = t.checked; rebuild(s, true); }
    else if (t.dataset.holes) { const s = sites.find(x => x.id == t.dataset.holes); s.holes = t.checked; rebuild(s, true); }
  });
  $('#siteBox').addEventListener('click', e => { const d = e.target.dataset && e.target.dataset.del; if (!d) return; const i = sites.findIndex(x => x.id == d); if (i >= 0) sites.splice(i, 1); renderSites(); draw(); });
  $('#btnPick').addEventListener('click', () => $('#file').click());
  $('#file').addEventListener('change', e => { [...e.target.files].forEach(addFile); e.target.value = ''; });
  const dz = $('#drop');
  ['dragenter', 'dragover'].forEach(k => dz.addEventListener(k, e => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(k => dz.addEventListener(k, e => { e.preventDefault(); dz.classList.remove('over'); }));
  dz.addEventListener('drop', e => [...(e.dataTransfer.files || [])].forEach(addFile));

  // ------------------------------------------------------------ 자료 받기
  async function getJson(url, ms) {
    for (let k = 0; k < 2; k++) {
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms || 60000);
      try {
        const r = await fetch(PROXY + encodeURIComponent(url), { signal: ac.signal });
        const t = await r.text();
        if (!r.ok) throw new Error('HTTP ' + r.status + (t ? ' ' + t.slice(0, 80) : ''));
        try { return JSON.parse(t); } catch (e) { throw new Error('응답 형식 오류: ' + t.slice(0, 80)); }
      } catch (e) { if (k === 1) throw new Error(e.name === 'AbortError' ? '시간 초과' : e.message); }
      finally { clearTimeout(tm); }
    }
  }
  async function fetchEgis(typeName, b5) {
    const N = 2000, out = [];
    for (let si = 0; si < 40000; si += N) {
      const j = await getJson(`${EGIS}?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&typeNames=EGIS:${typeName}&srsName=EPSG:5186&bbox=${b5.map(v => v.toFixed(1)).join(',')},EPSG:5186&count=${N}&startIndex=${si}`);
      const fs = (j.features || []).filter(f => f.geometry);
      out.push(...fs);
      const tot = j.numberMatched != null ? Number(j.numberMatched) : null;
      if (fs.length < N || (tot != null && out.length >= tot)) break;
    }
    return out;
  }
  async function fetchVworld(data, b5) {
    if (!vkey()) throw new Error('브이월드 인증키가 없습니다');
    const cs = [[b5[0], b5[1]], [b5[2], b5[1]], [b5[2], b5[3]], [b5[0], b5[3]]].map(p => proj4('EPSG:5186', 'EPSG:4326', p));
    const box = [Math.min(...cs.map(c => c[0])), Math.min(...cs.map(c => c[1])), Math.max(...cs.map(c => c[0])), Math.max(...cs.map(c => c[1]))].map(v => v.toFixed(6));
    const out = [];
    // 주의: crs 를 5186 으로 주면 검색 상자(BOX)도 5186 으로 읽어 결과가 비어 버린다. 4326 으로 받고 여기서 5186 으로 바꾼다.
    const tf = c => typeof c[0] === 'number' ? proj4('EPSG:4326', 'EPSG:5186', [c[0], c[1]]) : c.map(tf);
    for (let page = 1; page <= 40; page++) {
      const j = await jsonp(`https://api.vworld.kr/req/data?service=data&request=GetFeature&format=json&crs=EPSG:4326&geometry=true&attribute=true&size=1000&page=${page}&data=${data}&geomFilter=BOX(${box.join(',')})&${VW()}`);
      const r = j.response || {};
      if (r.status === 'NOT_FOUND') break;
      if (r.status !== 'OK') throw new Error((r.error && r.error.text) || r.status);
      const fs = (r.result && r.result.featureCollection && r.result.featureCollection.features) || [];
      fs.forEach(f => { if (f.geometry) f.geometry = { type: f.geometry.type, coordinates: tf(f.geometry.coordinates) }; });
      out.push(...fs.filter(f => f.geometry));
      if (out.length >= Number(r.record && r.record.total) || !fs.length) break;
    }
    return out;
  }

  // ------------------------------------------------------------ 판정
  let state = null;   // { site, total, rows: [{ area, geom, names, errs, est, estGeom }], ref }
  const rd = new jsts.io.GeoJSONReader(), fac = new jsts.geom.GeometryFactory();
  const U = arr => { arr = arr.filter(Boolean); if (!arr.length) return null; if (arr.length === 1) return arr[0]; try { return jsts.operation.union.UnaryUnionOp.union(fac.createGeometryCollection(arr)); } catch (e) { return arr.reduce((a, b) => { try { return a.union(b); } catch (e2) { return a; } }); } };
  const codeOf = p => ((p && (p.LADRE_NO || p.ladre_no || '')).match(/U[A-Z0-9]{2}\d{3}/) || [''])[0];
  const nameOf = p => (p && (p.TRGT_NM || p.uname || p.wet_name || p.name || p.TRGT_INFO)) || '';
  const PARCEL = 'LP_PA_CBND_BUBUN';
  const I4A = ROWS.findIndex(r => r.no === '4' && r.sub === '가'), I4B = ROWS.findIndex(r => r.no === '4' && r.sub === '나');
  const cut = (g, site, senv) => {
    if (!g.getEnvelopeInternal().intersects(senv)) return null;
    let x = null; try { x = g.intersection(site); } catch (e) { try { x = g.buffer(0).intersection(site); } catch (e2) { x = null; } }
    return x && x.getArea() > 0.01 ? x : null;
  };
  const readG = gm => { try { let g = rd.read(gm); if (!g.isValid()) g = g.buffer(0); return g; } catch (e) { return null; } };
  const safe = (fn, a, b) => { try { return fn(a, b); } catch (e) { try { return fn(a.buffer(0), b.buffer(0)); } catch (e2) { return null; } } };
  const num = id => { const el = $('#' + id); if (!el) return null; const v = String(el.value || '').replace(/,/g, '').trim(); return v === '' || isNaN(Number(v)) ? null : Number(v); };
  const chk = id => !!($('#' + id) && $('#' + id).checked);
  const lab = r => `${r.no}호${r.sub ? ' ' + r.sub + '목' : ''} ${r.name}`;
  const isAuto = r => !!(r.src || r.vw);

  async function run() {
    const btn = $('#btnRun'), msg = $('#msg');
    const geoms = sites.filter(s => s.geometry).map(s => rd.read(s.geometry));
    if (!geoms.length) return;
    let site = U(geoms); try { if (!site.isValid()) site = site.buffer(0); } catch (e) { /* 그대로 */ }
    const total = site.getArea(), env = site.getEnvelopeInternal(), P = 200;
    const b5 = [env.getMinX() - P, env.getMinY() - P, env.getMaxX() + P, env.getMaxY() + P];
    const senv = site.getEnvelopeInternal();
    btn.disabled = true; msg.hidden = false; srcZone.clear();
    const jobs = new Map();
    ROWS.concat([REF]).forEach(r => { (r.src || []).forEach(t => jobs.set('e:' + t, { kind: 'e', t })); (r.vw || []).forEach(t => jobs.set('v:' + t, { kind: 'v', t })); });
    jobs.set('p:' + PARCEL, { kind: 'p', t: PARCEL });   // 준보전산지 추정용 (지목 임야 필지, 사업지구 범위만)
    const res = {};
    let done = 0;
    const list = [...jobs.entries()];
    msg.textContent = `지역·지구 자료 받는 중... 0 / ${jobs.size}`;
    const pb = [env.getMinX(), env.getMinY(), env.getMaxX(), env.getMaxY()];
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (list.length) {
        const [k, jb] = list.shift();
        try { res[k] = { feats: jb.kind === 'e' ? await fetchEgis(jb.t, b5) : await fetchVworld(jb.t, jb.kind === 'p' ? pb : b5) }; }
        catch (e) { res[k] = { err: e.message }; }
        msg.textContent = `지역·지구 자료 받는 중... ${++done} / ${jobs.size}`;
      }
    }));
    msg.textContent = '면적 계산 중...';
    await new Promise(r => setTimeout(r, 20));
    const calc = (r, ri) => {
      const pieces = [], names = new Set(), errs = [], olf = [];
      const take = (k, label) => {
        const x = res[k]; if (!x) return;
        if (x.err) { errs.push(label + ': ' + x.err); return; }
        x.feats.forEach(f => {
          if (r.code && codeOf(f.properties) !== r.code) return;
          if (r.codeRe && !r.codeRe.test(codeOf(f.properties))) return;
          if (r.minus != null && ROWS[r.minus].codeRe && ROWS[r.minus].codeRe.test(codeOf(f.properties))) return;
          const g = readG(f.geometry); if (!g) return;
          if (ri != null) { const of = read5186(f.geometry); of.set('ri', ri); olf.push(of); }
          const x2 = cut(g, site, senv);
          if (x2) { pieces.push(x2); const n = nameOf(f.properties); if (n) names.add(n); }
        });
      };
      (r.src || []).forEach(t => take('e:' + t, '환경공간정보 ' + t));
      (r.vw || []).forEach(t => take('v:' + t, '브이월드 ' + t));
      const u = U(pieces);
      return { area: u ? u.getArea() : 0, geom: u, names: [...names], errs, olf };
    };
    const rows = ROWS.map((r, i) => {
      if (!isAuto(r)) return { area: 0, names: [], errs: [] };
      const c = calc(r, i); srcZone.addFeatures(c.olf); delete c.olf; return c;
    });
    // 도시지역(녹지 외) = 도시지역 전체 - 녹지지역
    ROWS.forEach((r, i) => { if (r.minus == null) return; const x = rows[i], m = rows[r.minus].geom; if (x.geom && m) { x.geom = safe((a, b) => a.difference(b), x.geom, m); x.area = x.geom ? x.geom.getArea() : 0; if (x.area < 0.5) { x.area = 0; x.geom = null; } } });
    // 준보전산지 추정: 사업지구 안 지목 '임야' 필지 - (공익용산지 + 임업용산지)
    const px = res['p:' + PARCEL], r4 = rows[I4B];
    if (px && px.err) r4.estErr = px.err;
    else if (px) {
      const fp = []; let nP = 0;
      px.feats.forEach(f => { if (!/임$/.test(String((f.properties || {}).jibun || '').trim())) return; const g = readG(f.geometry); if (!g) return; const x = cut(g, site, senv); if (x) { fp.push(x); nP++; } });
      let F = U(fp);
      if (F) { const bo = U([rows[I4A].geom, r4.geom]); if (bo) F = safe((a, b) => a.difference(b), F, bo) || F; }
      const est = F ? F.getArea() : 0;
      r4.est = est < 1 ? 0 : est; r4.estGeom = est < 1 ? null : F; r4.forestN = nP;
    }
    const ref = calc(REF, null);
    state = { site, total, rows, ref };
    render();
    map.updateSize();
    if (srcSite.getFeatures().length) map.getView().fit(srcSite.getExtent(), { padding: [50, 50, 50, 50], maxZoom: 18 });
    btn.disabled = false;
    const errN = rows.filter(r => r.errs.length).length + (r4.estErr ? 1 : 0);
    msg.textContent = `완료 · 도면 면적 ${fmt(total)}㎡` + (errN ? `\n자료를 받지 못한 항목 ${errN}개 (표에 빨간 글씨로 표시). 다시 판정을 누르면 다시 받습니다.` : '');
  }

  // 면적 보정: 발주처 사업계획 면적을 넣으면 모든 면적을 같은 비율로 맞춤. 비우면 도면 면적 그대로
  const factor = () => { const t = num('fixArea'); return t && t > 0 && state && state.total > 0 ? t / state.total : 1; };

  function judge(r, x, f) {
    const T = state.total * f;
    const o = { area: x.area * f, min: r.min, status: '' };
    if (r.flag) {
      const on = chk(r.flag);
      if (r.whole) { o.area = on ? T : null; o.status = !on ? '해당 없음' : (T >= r.min ? '해당' : '비해당'); }
      else { o.area = null; o.min = null; o.status = on ? '해당' : '해당 없음'; }
      return o;
    }
    if (r.minHousing && chk('qHousing')) o.min = r.minHousing;
    if (r.manual) { const v = num(r.inp); o.area = v; if (v == null) { o.status = '직접 확인'; return o; } }
    else if (r.add) { const v = num('mSemi'); o.semi = v != null ? v : (x.est || 0) * f; o.semiEst = v == null; o.area = x.area * f + o.semi; }
    if (x.errs && x.errs.length && !o.area) { o.status = '조회 실패'; return o; }
    o.status = o.area >= o.min ? '해당' : (o.area > 0 ? '비해당' : '해당 없음');
    if (r.needType && o.status === '해당') { const t = ($('#q1a') || {}).value || ''; if (t === 'none') o.status = '해당 없음'; else if (!t) o.status = '사업 종류 확인'; }
    return o;
  }
  const TAG = { '해당': 'hit', '비해당': 'below', '해당 없음': 'none', '직접 확인': 'warn', '조회 실패': 'warn', '조례 확인': 'warn', '사업 종류 확인': 'warn', '대상': 'hit', '대상 아님': 'ok', '제외': 'warn' };
  const tag = s => `<span class="tag ${TAG[s] || ''}">${esc(s)}</span>`;

  // ------------------------------------------------------------ 비고 반영 계산
  function bigo(J, f) {
    const T = state.total * f, out = { lines: [], terms: [] };
    const exSel = ($('#b4') || {}).value || '';
    const forestOnly = chk('b8only');
    const dev = num('b10'), fe = dev && dev > 0 && T > 0 ? f * dev / T : f;   // 비고 10: 실제 개발 면적 기준
    const Tn = state.total * fe;
    // 비고 2·8·9: 겹치는 땅은 한 번만, 1호보다 2·3·5~8호, 그 안에서는 기준이 작은 항목에 넣는다
    const t1 = ($('#q1a') || {}).value || '', type1 = /^[1-5]$/.test(t1);
    const cand = ROWS.map((r, i) => ({ r, i })).filter(({ r }) => isAuto(r) && (r.no !== '4' || forestOnly) && (!r.needType || type1));
    const grp = r => (r.no === '1' || r.no === '4') ? 1 : 0;   // 2·3·5~8호 먼저, 1호·4호는 그 다음 (겹치면 기준 작은 쪽)
    cand.sort((a, b) => grp(a.r) - grp(b.r) || a.r.min - b.r.min || a.i - b.i);
    let rem = state.site, rawSum = 0, partSum = 0;
    cand.forEach(({ r, i }) => {
      const x = state.rows[i];
      const useEst = r.add && num('mSemi') == null;
      const g = useEst ? U([x.geom, x.estGeom]) : x.geom;
      if (!g || !rem) return;
      rawSum += g.getArea();
      const p = safe((a, b) => a.intersection(b), g, rem), a = p ? p.getArea() * fe : 0;
      if (a > 0.5) { out.terms.push({ label: lab(r), area: a, min: r.min }); partSum += a / fe; }
      rem = safe((a2, b2) => a2.difference(b2), rem, g) || rem;
    });
    if (forestOnly && num('mSemi') != null) { const v = num('mSemi'); const t = out.terms.find(t => t.label.startsWith('4호 나목')); if (t) t.area += v; else if (v > 0) out.terms.push({ label: lab(ROWS[I4B]), area: v, min: ROWS[I4B].min }); }
    ROWS.forEach(r => { if (r.manual) { const v = num(r.inp); if (v > 0) out.terms.push({ label: lab(r) + ' (입력)', area: v, min: r.minHousing && chk('qHousing') ? r.minHousing : r.min }); } });
    out.sum = out.terms.reduce((s, t) => s + t.area / t.min, 0);
    out.overlap = Math.max(0, (rawSum - partSum)) * fe;
    const in1 = ROWS.some((r, i) => r.no === '1' && r.sub !== '가' && state.rows[i].area > 0.5);
    const b7 = num('b7'), b11 = num('b11');
    const hit7 = in1 && b7 != null && b7 >= 5000;
    let hit11 = false, m11 = null, hit11b = false;
    const b11b = num('b11b');
    if (b11b != null && b11b > 0 && out.terms.length) { const main = out.terms.slice().sort((a, b) => b.area - a.area)[0]; m11 = m11 || main; hit11b = b11b + Tn >= main.min; }
    if (b11 != null && b11 > 0 && out.terms.length) {
      const main = out.terms.slice().sort((a, b) => b.area - a.area)[0]; m11 = main;
      hit11 = b11 + Tn >= main.min && Tn >= main.min * 0.3;
    }
    const hitR = chk('qSmallRiver') && T >= 7500, hitG = chk('qGrass') && T >= 30000;
    out.ex = exSel; out.forestOnly = forestOnly; out.hit7 = hit7; out.hit11 = hit11; out.hit11b = hit11b; out.b11b = b11b; out.type1 = type1; out.m11 = m11; out.b7 = b7; out.b11 = b11; out.in1 = in1; out.dev = dev; out.Tn = Tn; out.hitR = hitR; out.hitG = hitG;
    out.final = exSel ? '제외' : (out.sum >= 1 - 1e-9 || hit7 || hit11 || hit11b || hitR || hitG) ? '대상' : '대상 아님';
    out.f = fe;
    return out;
  }

  function render() {
    if (!state) return;
    const f = factor(), T = state.total * f;
    $('#siteSum').textContent = f !== 1 ? `사업계획 면적 ${fmt(T)}㎡ (보정, 도면 ${fmt(state.total)}㎡)` : `도면 면적 ${fmt(state.total)}㎡`;
    $('#fixNote').textContent = f !== 1 ? `보정 비율 ${(f * 100).toFixed(3)}% (도면 ${fmt(state.total)}㎡ → ${fmt(T)}㎡)` : '';
    const J = ROWS.map((r, i) => judge(r, state.rows[i], f));
    const hits = ROWS.filter((r, i) => J[i].status === '해당');
    const left = ROWS.filter((r, i) => J[i].status === '직접 확인' || J[i].status === '조회 실패' || J[i].status === '사업 종류 확인');
    // 판정 상자: 항상 면적을 보여준다
    const inside = ROWS.map((r, i) => ({ r, j: J[i] })).filter(({ j }) => j.area > 0.005);
    const chipA = ({ r, j }) => `<span class="chip ${j.status === '해당' ? 'hit' : ''}">${esc(r.name)} <b>${fmt(j.area)}㎡</b> / 기준 ${fmt0(j.min)}㎡</span>`;
    const v = $('#verdict');
    const areaLine = `<div class="sm">사업계획 면적 <b>${fmt(T)}㎡</b>${f !== 1 ? ' (보정)' : ''} · 걸치는 지역·지구</div><div class="chips">${inside.length ? inside.map(chipA).join('') : '<span class="chip">별표 4 지역·지구에 걸치는 곳 없음</span>'}</div>`;
    const leftLine = left.length ? `<div class="sm hint">직접 확인 항목 ${new Set(left.map(r => r.no + r.sub)).size}개 (${[...new Set(left.map(r => r.no + '호 ' + r.sub + '목'))].map(esc).join(', ')})는 해당하면 왼쪽 3번에 입력하세요</div>` : '';
    if (hits.length) { v.className = 'verdict yes'; v.innerHTML = `<div class="mark">대상</div><div><div class="big">본표 기준 소규모 환경영향평가 대상 (${[...new Set(hits.map(r => r.no + '호' + (r.sub ? ' ' + r.sub + '목' : '')))].map(esc).join(', ')})</div>${areaLine}${leftLine}</div>`; }
    else { v.className = 'verdict no'; v.innerHTML = `<div class="mark">미해당</div><div><div class="big">본표 기준으로는 기준 면적을 넘는 항목이 없습니다</div>${areaLine}${leftLine}</div>`; }
    // 본표 표
    let h = '<thead><tr><th>구분</th><th>지역·지구</th><th>기준 면적(㎡)</th><th>사업지구 내 면적(㎡)</th><th>판정</th><th>비고</th></tr></thead><tbody>';
    const rowHtml = (r, i) => {
      const x = state.rows[i], j = J[i];
      const cls = j.status === '해당' ? 'hit' : j.status === '해당 없음' ? 'off' : '';
      let note = '';
      const br = () => (note ? '<br>' : '');
      if (x.names && x.names.length) note += esc(x.names.slice(0, 4).join(', ')) + (x.names.length > 4 ? ' 외' : '');
      if (r.add) note += `${br()}<small>임업용 ${fmt(x.area * f)} + 준보전 </small>` + (x.estErr ? `<small style="color:#b3261e">추정 실패: ${esc(x.estErr)}</small>` : j.semiEst ? `<span class="est">${fmt(j.semi)} (추정)</span>` : `<b>${fmt(j.semi)} (입력)</b>`);
      if (r.manual) note += `${br()}<small>${j.area == null ? '왼쪽 직접 확인 항목에서 입력' : '왼쪽에서 입력한 값'}</small>`;
      if (r.flag) note += `${br()}<small>왼쪽 직접 확인 항목에서 체크${r.whole ? ' (사업계획 면적 전체로 비교)' : ''}</small>`;
      if (r.minHousing && chk('qHousing')) note += `${br()}<small>공동주택 기준 적용</small>`;
      if (r.needType) { const t = ($('#q1a') || {}).value || ''; note += `${br()}<small>${t === 'none' ? '5가지 사업이 아니라 적용 안 함' : t ? '사업 종류 ' + t + ') 적용' : '5가지 사업(체육시설·골재·어항·기반시설·지구단위계획)일 때만. 왼쪽 3번에서 선택'}</small>`; }
      if (x.errs && x.errs.length) note += `${br()}<small style="color:#b3261e">${esc(x.errs.join(' / '))}</small>`;
      return `<tr class="${cls}"><td class="c">${esc(r.no)}${r.sub ? ' ' + esc(r.sub) : ''}</td><td><span class="sw" style="background:${r.col}"></span>${esc(r.name)}</td>
        <td class="num">${j.min ? fmt0(j.min) : '-'}</td><td class="num">${j.area == null ? '-' : fmt(j.area)}</td><td class="j">${tag(j.status)}</td><td>${note}</td></tr>`;
    };
    let lastNo = null;
    ROWS.forEach((r, i) => {
      if (!isAuto(r)) return;
      if (r.no !== lastNo) {
        lastNo = r.no;
        const g0 = ROWS.find(q => q.no === r.no && q.g);
        h += `<tr class="grp"><td colspan="6">${esc(r.no)}. ${esc(g0 ? g0.g : '')}</td></tr>`;
      }
      h += rowHtml(r, i);
    });
    h += `<tr class="grp man"><td colspan="6">직접 확인 항목 (자동 확인 불가, 왼쪽에서 입력·체크)</td></tr>`;
    ROWS.forEach((r, i) => { if (!isAuto(r)) h += rowHtml(r, i); });
    const min9 = 3000, s9 = T >= min9 ? '조례 확인' : '해당 없음';
    h += `<tr class="grp"><td colspan="6">9. 그 밖의 개발사업 (참고)</td></tr><tr><td class="c">9</td><td>제1~8호 최소 대상면적(5,000㎡)의 60% 이상인 사업 중 조례로 정하는 사업 등</td><td class="num">${fmt0(min9)}</td><td class="num">${fmt(T)}</td><td class="j">${tag(s9)}</td><td><small>시·도 또는 시·군·구 조례, 환경정책위원회 의견에 따름</small></td></tr></tbody>`;
    $('#tbl').innerHTML = h;
    const A = ROWS.slice(0, 7).map((r, i) => [r.name, state.rows[i].area * f]).filter(x => x[1] > 0.005);
    const city = state.ref.area * f, none = Math.max(0, T - A.reduce((s, x) => s + x[1], 0) - city);
    $('#resInfo').textContent = '본표 판정 (항목별 기준 면적과 비교)';
    $('#notes').innerHTML = `<b>용도지역 구성</b> ${A.map(x => `${esc(x[0])} ${fmt(x[1])}㎡`).join(', ') || '-'}${none > 0.5 ? `, 용도지역 자료 없음 ${fmt(none)}㎡` : ''}<br>
      · 면적은 EPSG:5186 평면 면적${f !== 1 ? `에 보정 비율 ${(f * 100).toFixed(3)}%를 곱한 값` : ''}입니다. 지역·지구 경계는 환경공간정보서비스(기후에너지환경부)·브이월드 자료라 고시 도면과 다를 수 있으니, 기준 근처 값은 토지이용계획확인서로 확인하세요.<br>
      · 준보전산지는 연속지적도의 지목 '임야' 필지에서 보전산지(공익용·임업용)를 뺀 추정치입니다. 산지정보시스템(산림청) 값이 있으면 왼쪽에 넣으세요.<br>
      · 시·도 생태·경관보전지역은 자료 서버가 응답하지 않아 반영하지 못했습니다.`;
    renderBigo(J, f);
    const used = ROWS.filter((r, i) => state.rows[i].area > 0.005);
    legendEl.innerHTML = used.map(r => `<div><i style="background:${r.col}"></i>${esc(r.name)}</div>`).join('');
    legendEl.hidden = !used.length;
    $('#empty').hidden = true; $('#result').hidden = false;
  }

  function renderBigo(J, f) {
    const b = bigo(J, f);
    const fin = b.final;
    let h = `<div class="bigo-head ${fin === '대상' ? 'yes' : fin === '제외' ? 'ex' : 'no'}"><span class="mark">${esc(fin)}</span><div><b>비고 반영 판정</b>
      <div class="sm">${fin === '제외' ? '비고 4·6의 제외 사업으로 선택했습니다' : `비고 9 합산 ${b.sum.toFixed(3)}${b.sum >= 1 ? ' (1 이상)' : ' (1 미만)'}${b.hit7 ? ' · 비고 7 가축분뇨 시설' : ''}${b.hit11 ? ' · 비고 11 누적' : ''}${b.hit11b ? ' · 비고 11의2 동시 신청' : ''}${b.hitR ? ' · 7호 라목' : ''}${b.hitG ? ' · 8호 초지' : ''}`}</div></div></div>`;
    h += `<table class="tbl sm-tbl"><thead><tr><th>적용 지역·지구 (겹침 제거)</th><th>면적(㎡)</th><th>기준(㎡)</th><th>면적/기준</th></tr></thead><tbody>`;
    h += b.terms.length ? b.terms.map(t => `<tr class="${t.area >= t.min ? 'hit' : ''}"><td>${esc(t.label)}</td><td class="num">${fmt(t.area)}</td><td class="num">${fmt0(t.min)}</td><td class="num">${(t.area / t.min).toFixed(3)}</td></tr>`).join('') : '<tr><td colspan="4" class="hint">걸치는 지역·지구 없음</td></tr>';
    h += `<tr class="sum"><td>합계 (비고 9: 1 이상이면 대상)</td><td class="num">${fmt(b.terms.reduce((s, t) => s + t.area, 0))}</td><td></td><td class="num"><b>${b.sum.toFixed(3)}</b></td></tr></tbody></table>`;
    const li = [];
    li.push(`<b>비고 2</b> 겹치는 땅은 한 번만 셉니다. 1호(도시·관리·농림·자연환경보전)와 2·3·5~8호가 겹치면 1호를 빼고, 그 안에서는 기준 면적이 작은 항목에 넣었습니다.${b.overlap >= 1 ? ` (겹쳐서 뺀 면적 ${fmt(b.overlap)}㎡)` : ''}`);
    if (!b.type1 && ROWS.some((r, i) => r.needType && state.rows[i].area > 0.5)) li.unshift(`<b>1호 가목</b> 도시지역은 5가지 사업(체육시설, 골재채취, 어항, 기반시설, 지구단위계획)일 때만 넣습니다. 왼쪽 3번에서 사업 종류를 고르지 않아 합산에서 뺐습니다.`);
    li.push(`<b>비고 8</b> ${b.forestOnly ? '산지전용허가 등만 받는 사업으로 설정해 4호(산지)를 넣었습니다. 1호와 4호가 겹치는 땅은 기준 면적이 작은 쪽에 넣었습니다.' : '다른 법률 허가와 함께 시행하는 사업으로 보고 4호(산지)는 빼고 1~3·5~7호로 계산했습니다. 산지전용허가 등만 받는 사업이면 왼쪽에서 바꾸세요.'}`);
    li.push(`<b>비고 9</b> 둘 이상의 지역에 걸치면 (면적 ÷ 기준 면적)의 합이 1 이상일 때 대상입니다.`);
    if (b.dev) li.push(`<b>비고 10</b> 실제 개발 면적 ${fmt(b.dev)}㎡ 기준으로 지역별 면적을 같은 비율로 줄여 계산했습니다.`);
    li.push(`<b>비고 7</b> ${b.b7 == null ? '가축분뇨 배출·처리시설 면적 입력 없음' : `가축분뇨 시설 ${fmt(b.b7)}㎡${b.in1 ? '' : ' (1호 나~라목 지역에 걸치지 않음)'} → ${b.hit7 ? '대상' : '해당 없음'}`}`);
    li.push(`<b>비고 11</b> ${b.b11 == null ? '10년 이내 50m 이내 기존 승인 면적 입력 없음' : `기존 ${fmt(b.b11)}㎡ + 이번 ${fmt(b.Tn)}㎡, 기준 ${b.m11 ? fmt0(b.m11.min) + '㎡(' + esc(b.m11.label) + ')' : '-'} → ${b.hit11 ? '대상' : '해당 없음'} (합이 기준 이상이고 이번 면적이 기준의 30% 이상일 때)`}`);
    li.push(`<b>비고 11의2</b> ${b.b11b == null ? '50m 이내 승인 신청 중인 인접 사업 면적 입력 없음' : `신청 중 ${fmt(b.b11b)}㎡ + 이번 ${fmt(b.Tn)}㎡ → ${b.hit11b ? '대상' : '해당 없음'} (합이 기준 이상일 때)`}`);
    li.push(`<b>비고 4·6</b> ${b.ex ? '제외 사업: ' + esc(b.ex) : '제외 사업 선택 없음'}`);
    li.push(`<b>비고 3·5·12</b> 의제 사업은 대상으로 봄(3), 농어촌정비사업은 따로 고시 가능(5), 규모는 승인 받으려는 규모(12). 자동 계산하지 않습니다.`);
    h += `<ul class="bigo-list">${li.map(x => `<li>${x}</li>`).join('')}</ul><div class="hint">비고는 해석에 따라 결과가 달라질 수 있습니다. 위 기준은 이 사이트의 계산 방식이며 최종 판단은 협의기관 의견을 따르세요.</div>`;
    $('#bigo').innerHTML = h;
    state.bigo = b;
    publish(J, f, b);
  }
  // 판정 결과를 바깥 화면(도로사업 판단)에 넘겨줌
  function publish(J, f, b) {
    try {
      const out = { total: state.total * f, factor: f, bigoFinal: b.final, bigoSum: b.sum,
        terms: b.terms.map(t => ({ label: t.label, area: t.area, min: t.min })),
        rows: ROWS.map((r, i) => ({ no: r.no, sub: r.sub, name: r.name, min: J[i].min, area: J[i].area, status: J[i].status })).filter(x => x.area > 0.005) };
      window.SOP_RESULT = out;
      if (window.parent !== window) window.parent.postMessage({ type: 'sopyeong-result', data: out }, location.origin);
    } catch (e) { /* 무시 */ }
  }

  // 입력 바뀌면 다시 계산 (다시 받지 않음)
  let rt = null;
  const rerender = () => { clearTimeout(rt); rt = setTimeout(() => render(), 250); };
  $('#side').addEventListener('input', e => { if (e.target.closest('.recalc')) rerender(); });
  $('#side').addEventListener('change', e => { if (e.target.closest('.recalc')) render(); });
  $('#btnRun').addEventListener('click', run);
  $('#btnCopy').addEventListener('click', () => {
    const tx = sel => [...document.querySelectorAll(sel + ' tr')].map(tr => [...tr.children].map(td => td.innerText.replace(/\s+/g, ' ').trim()).join('\t'));
    const vt = $('#verdict').innerText.replace(/\n+/g, ' / ');
    const bt = state && state.bigo ? `비고 반영 판정: ${state.bigo.final} (비고 9 합산 ${state.bigo.sum.toFixed(3)})` : '';
    navigator.clipboard.writeText([vt, ''].concat(tx('#tbl'), ['', bt], tx('#bigo .sm-tbl')).join('\n')).then(() => toast('표를 복사했습니다. 엑셀에 붙여넣으세요.'), () => toast('복사하지 못했습니다.', 'warn'));
  });
  // 입력 창 열고 닫기
  function setSide(open) {
    $('#app').classList.toggle('closed', !open); $('#sideLbl').textContent = open ? '입력 창 닫기' : '입력 창 열기';
    try { localStorage.setItem('sopSide', open ? '1' : '0'); } catch (e) { /* 무시 */ }
    setTimeout(() => map.updateSize(), 230);
  }
  $('#btnSide').addEventListener('click', () => setSide($('#app').classList.contains('closed')));
  setSide(localStorage.getItem('sopSide') !== '0');
  // 지도 키: 있으면 감추고, 없을 때만 입력칸을 보인다
  function keyUi() { $('#keySec').hidden = !!vkey(); }
  $('#vkey').addEventListener('change', e => { saveKey(e.target.value); setBase(); keyUi(); if (vkey()) toast('키를 저장했습니다.'); });
  keyUi();
  if (QS.get('q1a') && $('#q1a')) { $('#q1a').value = QS.get('q1a'); }
})();
