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
  const PROXY = 'https://ecozm-proxy.seungw002799.workers.dev/?url=';
  const EGIS = 'https://api.mcee.go.kr/geoserver/ows';
  proj4.defs('EPSG:5186', '+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs');
  ol.proj.proj4.register(proj4);

  // ------------------------------------------------------------ 설정 (생태자연도 도구와 같은 주소라 같은 저장값 사용)
  const cfg = (() => { try { return JSON.parse(localStorage.getItem('ecoCfg') || '{}') || {}; } catch (e) { return {}; } })();
  const vkey = () => String(cfg.vworldKey || '').replace(/[^0-9A-Za-z-]/g, '').toUpperCase();
  function saveKey(v) { cfg.vworldKey = String(v || '').replace(/[^0-9A-Za-z-]/g, '').toUpperCase(); try { const c = JSON.parse(localStorage.getItem('ecoCfg') || '{}') || {}; c.vworldKey = cfg.vworldKey; localStorage.setItem('ecoCfg', JSON.stringify(c)); } catch (e) { /* 무시 */ } }

  function toast(t, kind) { const el = $('#toast'); el.textContent = t; el.className = 'toast ' + (kind || ''); el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, kind === 'error' ? 7000 : 4000); }

  // ------------------------------------------------------------ 별표 4 항목
  // src: 환경공간정보 레이어(typeName), code: LADRE_NO 안의 지역·지구 코드로 다시 거름, vw: 브이월드 2D데이터
  const ROWS = [
    { no: '1', sub: '가', g: '「국토의 계획 및 이용에 관한 법률」 적용지역', name: '보전관리지역', min: 5000, src: ['K40UQB001'], code: 'UQB300', col: '#7FBF5F' },
    { no: '1', sub: '가', name: '생산관리지역', min: 7500, src: ['K40UQB001'], code: 'UQB200', col: '#B5D96A' },
    { no: '1', sub: '가', name: '계획관리지역', min: 10000, src: ['K40UQB001'], code: 'UQB100', col: '#F2C75C' },
    { no: '1', sub: '나', name: '농림지역', min: 7500, src: ['K41UQC001'], col: '#9BD48E' },
    { no: '1', sub: '다', name: '자연환경보전지역', min: 5000, src: ['K42UQD001'], col: '#4FA7C9' },
    { no: '2', sub: '', g: '「개발제한구역법」 적용지역', name: '개발제한구역', min: 5000, src: ['K17UDV100'], col: '#8FD3E8' },
    { no: '3', sub: '가', g: '「자연환경보전법」·「야생생물법」 적용지역', name: '생태·경관핵심보전구역', min: 5000, src: ['L06UMC510'], col: '#2E7D32' },
    { no: '3', sub: '가', name: '생태·경관완충보전구역', min: 7500, src: ['L07UMC520'], col: '#66BB6A' },
    { no: '3', sub: '가', name: '생태·경관전이보전구역', min: 10000, src: ['L08UMC530'], col: '#A5D6A7' },
    { no: '3', sub: '나', name: '자연유보지역', min: 5000, manual: '전국 자료 없음 (비무장지대 등). 해당하면 면적 입력', col: '#999' },
    { no: '3', sub: '다', name: '야생생물 특별보호구역·보호구역', min: 5000, src: ['K03UMS100'], vw: ['LT_C_UM221'], col: '#C62828' },
    { no: '4', sub: '가', g: '「산지관리법」 적용지역', name: '공익용산지', min: 10000, src: ['K28UFM120'], col: '#558B2F' },
    { no: '4', sub: '나', name: '공익용산지 외의 산지 (임업용산지·준보전산지)', min: 30000, src: ['K27UFM110'], add: '준보전산지는 자료 없음. 토지이음에서 확인 후 면적 더하기', col: '#8D6E63' },
    { no: '5', sub: '가', g: '「자연공원법」 적용지역', name: '공원자연보존지구', min: 5000, src: ['L02UMB100'], col: '#1B5E20' },
    { no: '5', sub: '나', name: '공원자연환경지구·공원마을지구·공원문화유산지구', min: 7500, src: ['L03UMB200', 'L05UMB400', 'L04UMB500'], col: '#81C784' },
    { no: '6', sub: '가', g: '「습지보전법」 적용지역', name: '습지보호지역', min: 5000, src: ['K13UMQ100'], vw: ['LT_C_WGISARWET'], col: '#00838F' },
    { no: '6', sub: '나', name: '습지주변관리지역', min: 7500, src: ['K14UMQ200'], col: '#4DB6AC' },
    { no: '6', sub: '다', name: '습지개선지역', min: 7500, src: ['K15UMQ300'], col: '#80CBC4' },
    { no: '7', sub: '가', g: '「수도법」·「하천법」·「소하천정비법」·「지하수법」 적용지역', name: '광역상수도가 설치된 호소 경계면 상류 1km 이내', min: 7500, minHousing: 5000, manual: '자동 판단 안 함 (호소·계획홍수위 자료 필요). 해당하면 면적 입력', col: '#999' },
    { no: '7', sub: '나', name: '하천구역', min: 10000, src: ['K31UJB100'], col: '#1E88E5' },
    { no: '7', sub: '다', name: '소하천구역', min: 7500, src: ['K33UJC100'], col: '#64B5F6' },
    { no: '7', sub: '라', name: '관리청이 시행하는 소하천정비사업', flag: 'qSmallRiver', col: '#999' },
    { no: '7', sub: '마', name: '지하수보전구역', min: 5000, src: ['K34UJE100'], col: '#3949AB' },
    { no: '8', sub: '', g: '「초지법」 적용지역', name: '초지조성허가 신청', min: 30000, flag: 'qGrass', whole: true, col: '#999' },
  ];
  ROWS.forEach((r, i) => { r.i = i; });
  const REF = { name: '도시지역 (별표 4 제1호 대상 아님)', src: ['K36UQA001'] };   // 용도지역 구성 확인용

  // ------------------------------------------------------------ 지도
  const srcSite = new ol.source.Vector(), srcZone = new ol.source.Vector();
  const baseLayer = new ol.layer.Tile({ zIndex: 0 });
  function setBase() {
    const k = vkey();
    baseLayer.setSource(k ? new ol.source.XYZ({ url: `https://api.vworld.kr/req/wmts/1.0.0/${k}/white/{z}/{y}/{x}.png`, crossOrigin: 'anonymous', minZoom: 6, maxZoom: 19 }) : new ol.source.OSM());
  }
  setBase();
  const zoneStyle = f => { const r = ROWS[f.get('ri')]; const c = r ? r.col : '#bbb'; const n = parseInt(c.slice(1), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; return new ol.style.Style({ fill: new ol.style.Fill({ color: `rgba(${rgb},0.38)` }), stroke: new ol.style.Stroke({ color: c, width: 1 }) }); };
  const map = new ol.Map({ target: 'map', layers: [baseLayer,
    new ol.layer.VectorImage({ source: srcZone, style: zoneStyle, zIndex: 2 }),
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
    if (!any) layers.forEach(l => { l.checked = l.closed > 0; });
  }
  function jsonp(url) {
    return new Promise((ok, no) => {
      const cb = 'vw_' + Math.random().toString(36).slice(2), s = document.createElement('script');
      const tm = setTimeout(() => { done(); no(new Error('시간 초과')); }, 30000);
      const done = () => { clearTimeout(tm); delete window[cb]; s.remove(); };
      window[cb] = d => { done(); ok(d); };
      s.onerror = () => { done(); no(new Error('요청 실패')); };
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
      s.outline = total > 500; s.gap = 5;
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
        const c = EcoBackend.crsCandidates(s.fileId, names, { outline: s.outline, gap: s.gap });
        s.cands = c.candidates || [];
        if (!s.cands.length) throw new Error('좌표계 후보를 찾지 못했습니다. 도면 좌표를 확인하세요.');
        s.crsIdx = await pickCrs(s.cands);
      }
      s.busy = '도형 만드는 중...'; renderSites();
      await new Promise(r => setTimeout(r, 10));
      const c = s.cands[s.crsIdx];
      const r = EcoBackend.buildSite(s.fileId, names, c.key, c.scale == null ? 1 : c.scale, { outline: s.outline, gap: s.gap });
      s.geometry = r.geometry; s.area = r.area; s.busy = '';
      draw(true); renderSites();
    } catch (e) { s.busy = ''; s.error = e.message; s.geometry = null; draw(); renderSites(); toast(e.message, 'error'); }
  }
  function draw(fit) {
    srcSite.clear();
    sites.filter(s => s.geometry).forEach(s => srcSite.addFeature(read5186(s.geometry)));
    $('#btnRun').disabled = !sites.some(s => s.geometry);
    if (fit && srcSite.getFeatures().length) map.getView().fit(srcSite.getExtent(), { padding: [40, 40, 40, 40], maxZoom: 18, duration: 250 });
    state = null; $('#result').hidden = true; srcZone.clear(); legendEl.hidden = true;
  }
  function renderSites() {
    $('#siteBox').innerHTML = sites.map(s => {
      const cs = (s.cands || []).map((c, i) => `<option value="${i}" ${i === s.crsIdx ? 'selected' : ''}>${esc(c.label)}${c.sgg ? ' · ' + esc(c.sgg) : ''}</option>`).join('');
      const ly = (s.layers || []).map((l, i) => `<label><input type="checkbox" data-sid="${s.id}" data-li="${i}" ${l.checked ? 'checked' : ''}><span>${esc(l.name || '(이름 없음)')}</span><span class="cnt">${l.count}개 · 닫힘 ${l.closed}</span></label>`).join('');
      return `<div class="site"><div class="row"><span class="nm">${esc(s.name)}</span><button class="btn x" data-del="${s.id}" type="button">삭제</button></div>
        ${s.busy ? `<div class="hint">${esc(s.busy)}</div>` : ''}${s.error ? `<div class="hint" style="color:#b3261e">${esc(s.error)}</div>` : ''}
        ${s.geometry ? `<div class="area">${fmt(s.area)} ㎡</div>` : ''}
        ${cs ? `<label class="field"><span>좌표계</span><select data-crs="${s.id}">${cs}</select></label>` : ''}
        ${ly ? `<details><summary>레이어 (${s.layers.filter(l => l.checked).length} / ${s.layers.length} 선택)</summary><div class="lyr">${ly}</div>
          <label class="check"><input type="checkbox" data-outline="${s.id}" ${s.outline ? 'checked' : ''}> 외곽선으로 합치기 (선이 많은 도면)</label></details>` : ''}</div>`;
    }).join('') + (sites.length > 1 ? '<div class="hint" style="margin-top:8px">· 여러 도면은 합쳐서 하나의 사업계획 면적으로 봅니다</div>' : '');
  }
  $('#siteBox').addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.crs) { const s = sites.find(x => x.id == t.dataset.crs); s.crsIdx = Number(t.value); rebuild(s, true); }
    else if (t.dataset.li != null) { const s = sites.find(x => x.id == t.dataset.sid); s.layers[Number(t.dataset.li)].checked = t.checked; rebuild(s, false); }
    else if (t.dataset.outline) { const s = sites.find(x => x.id == t.dataset.outline); s.outline = t.checked; rebuild(s, false); }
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
    for (let page = 1; page <= 10; page++) {
      const j = await jsonp(`https://api.vworld.kr/req/data?service=data&request=GetFeature&format=json&crs=EPSG:5186&geometry=true&attribute=true&size=1000&page=${page}&data=${data}&geomFilter=BOX(${box.join(',')})&${VW()}`);
      const r = j.response || {};
      if (r.status === 'NOT_FOUND') break;
      if (r.status !== 'OK') throw new Error((r.error && r.error.text) || r.status);
      const fs = (r.result && r.result.featureCollection && r.result.featureCollection.features) || [];
      out.push(...fs.filter(f => f.geometry));
      if (out.length >= Number(r.record && r.record.total) || !fs.length) break;
    }
    return out;
  }

  // ------------------------------------------------------------ 판정
  let state = null;   // { site, total, rows: [{ area, names, err }], ref }
  const rd = new jsts.io.GeoJSONReader(), wr = new jsts.io.GeoJSONWriter(), fac = new jsts.geom.GeometryFactory();
  const U = arr => { if (!arr.length) return null; if (arr.length === 1) return arr[0]; try { return jsts.operation.union.UnaryUnionOp.union(fac.createGeometryCollection(arr)); } catch (e) { return arr.reduce((a, b) => { try { return a.union(b); } catch (e2) { return a; } }); } };
  const codeOf = p => ((p && (p.LADRE_NO || p.ladre_no || '')).match(/U[A-Z0-9]{2}\d{3}/) || [''])[0];
  const nameOf = p => (p && (p.TRGT_NM || p.uname || p.wet_name || p.name || p.TRGT_INFO)) || '';

  async function run() {
    const btn = $('#btnRun'), msg = $('#msg');
    const geoms = sites.filter(s => s.geometry).map(s => rd.read(s.geometry));
    if (!geoms.length) return;
    let site = U(geoms); try { if (!site.isValid()) site = site.buffer(0); } catch (e) { /* 그대로 */ }
    const total = site.getArea(), env = site.getEnvelopeInternal(), P = 200;
    const b5 = [env.getMinX() - P, env.getMinY() - P, env.getMaxX() + P, env.getMaxY() + P];
    const senv = site.getEnvelopeInternal();
    btn.disabled = true; msg.hidden = false; srcZone.clear();
    // 레이어별로 한 번만 받기
    const jobs = new Map();
    ROWS.concat([REF]).forEach(r => { (r.src || []).forEach(t => jobs.set('e:' + t, { kind: 'e', t })); (r.vw || []).forEach(t => jobs.set('v:' + t, { kind: 'v', t })); });
    const res = {};
    let done = 0;
    const list = [...jobs.entries()];
    msg.textContent = `지역·지구 자료 받는 중... 0 / ${list.length}`;
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (list.length) {
        const [k, jb] = list.shift();
        try { res[k] = { feats: jb.kind === 'e' ? await fetchEgis(jb.t, b5) : await fetchVworld(jb.t, b5) }; }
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
          let g; try { g = rd.read(f.geometry); if (!g.isValid()) g = g.buffer(0); } catch (e) { return; }
          if (ri != null) { const of = read5186(f.geometry); of.set('ri', ri); olf.push(of); }
          if (!g.getEnvelopeInternal().intersects(senv)) return;
          let x2 = null; try { x2 = g.intersection(site); } catch (e) { try { x2 = g.buffer(0).intersection(site); } catch (e2) { x2 = null; } }
          if (x2 && x2.getArea() > 0.01) { pieces.push(x2); const n = nameOf(f.properties); if (n) names.add(n); }
        });
      };
      (r.src || []).forEach(t => take('e:' + t, '환경공간정보 ' + t));
      (r.vw || []).forEach(t => take('v:' + t, '브이월드 ' + t));
      const u = U(pieces);
      return { area: u ? u.getArea() : 0, names: [...names], errs, olf };
    };
    const rows = ROWS.map((r, i) => {
      if (!r.src && !r.vw) return { area: 0, names: [], errs: [] };
      const c = calc(r, i); srcZone.addFeatures(c.olf); delete c.olf; return c;
    });
    const ref = calc(REF, null);
    state = { total, rows, ref, man: (state && state.man) || {} };
    render();
    map.updateSize();
    if (srcSite.getFeatures().length) map.getView().fit(srcSite.getExtent(), { padding: [30, 30, 30, 30], maxZoom: 18 });
    btn.disabled = false;
    const errN = rows.filter(r => r.errs.length).length;
    msg.textContent = `완료 · 사업계획 면적 ${fmt(total)}㎡` + (errN ? `\n자료를 받지 못한 항목 ${errN}개 (표에 표시)` : '');
  }

  function judge(r, x) {
    const o = { area: x.area, min: r.min, status: '', ratio: null };
    if (r.flag) {
      const on = $('#' + r.flag).checked;
      if (r.whole) { o.area = on ? state.total : 0; o.status = !on ? '해당 없음' : (state.total >= r.min ? '해당' : '비해당'); o.ratio = on ? state.total / r.min : null; }
      else { o.area = null; o.min = null; o.status = on ? '해당' : '해당 없음'; }
      return o;
    }
    if (r.minHousing && $('#qHousing').checked) o.min = r.minHousing;
    const man = Number(state.man[r.i]) || 0;
    if (r.manual) { o.area = man; if (!man) { o.status = '직접 확인'; return o; } }
    else if (r.add) o.area = x.area + man;
    if (x.errs && x.errs.length && !o.area) { o.status = '조회 실패'; return o; }
    o.ratio = o.area / o.min;
    o.status = o.area >= o.min ? '해당' : (o.area > 0 ? '비해당' : '해당 없음');
    return o;
  }
  function render() {
    if (!state) return;
    const J = ROWS.map((r, i) => judge(r, state.rows[i]));
    const hits = ROWS.filter((r, i) => J[i].status === '해당');
    const manualLeft = ROWS.filter((r, i) => J[i].status === '직접 확인' || J[i].status === '조회 실패');
    const lab = r => `${r.no}호${r.sub ? ' ' + r.sub + '목' : ''} ${r.name}`;
    const v = $('#verdict');
    if (hits.length) { v.className = 'verdict yes'; v.innerHTML = `소규모 환경영향평가 대상에 해당합니다<span class="sm">해당 항목: ${hits.map(r => esc(lab(r))).join(', ')}</span>`; }
    else { v.className = 'verdict no'; v.innerHTML = `별표 4 항목별 면적 기준으로는 해당하는 항목이 없습니다<span class="sm">둘 이상의 지역에 걸친 경우의 합산(비고 9) 등 비고는 반영하지 않았습니다. 별도로 검토하세요.</span>`; }
    if (manualLeft.length) v.innerHTML += `<span class="sm">직접 확인할 항목: ${manualLeft.map(r => esc(lab(r))).join(', ')}</span>`;
    let h = '<tr><th>구분</th><th>지역·지구</th><th>최소 대상면적(㎡)</th><th>사업지구 내 면적(㎡)</th><th>비율</th><th>판정</th><th>비고</th></tr>';
    ROWS.forEach((r, i) => {
      const x = state.rows[i], j = J[i];
      if (r.g) h += `<tr class="grp"><td colspan="7">${esc(r.no)}. ${esc(r.g)}</td></tr>`;
      const cls = j.status === '해당' ? 'hit' : (j.status === '직접 확인' || j.status === '조회 실패') ? 'manual' : '';
      let note = '';
      if (x.names && x.names.length) note += esc(x.names.slice(0, 4).join(', ')) + (x.names.length > 4 ? ' 외' : '');
      if (r.manual) note += `${note ? '<br>' : ''}<small>${esc(r.manual)}</small><br><input class="man" type="number" min="0" step="any" data-man="${i}" value="${state.man[i] || ''}" placeholder="면적 ㎡">`;
      if (r.add) note += `${note ? '<br>' : ''}<small>${esc(r.add)}</small><br>+ <input class="man" type="number" min="0" step="any" data-man="${i}" value="${state.man[i] || ''}" placeholder="준보전 ㎡">`;
      if (r.flag && !r.whole) note += '<small>사업 성격에서 체크</small>';
      if (r.whole) note += '<small>사업 성격에서 체크하면 사업계획 면적 전체로 비교</small>';
      if (r.minHousing) note += `${note ? '<br>' : ''}<small>공동주택은 5,000㎡</small>`;
      if (x.errs && x.errs.length) note += `${note ? '<br>' : ''}<small style="color:#b3261e">${esc(x.errs.join(' / '))}</small>`;
      h += `<tr class="${cls}"><td class="c">${esc(r.no)}${r.sub ? ' ' + esc(r.sub) : ''}</td><td><span class="sw" style="background:${r.col}"></span>${esc(r.name)}</td>
        <td class="num">${j.min ? fmt0(j.min) : '-'}</td><td class="num">${j.area == null ? '-' : fmt(j.area)}</td><td class="num">${j.ratio == null ? '-' : j.ratio.toFixed(3)}</td><td class="j">${esc(j.status)}</td><td>${note}</td></tr>`;
    });
    // 9호: 참고
    const min9 = 3000;
    h += `<tr class="grp"><td colspan="7">9. 그 밖의 개발사업 (참고)</td></tr><tr class="manual"><td class="c">9</td><td>제1~8호 최소 대상면적(5,000㎡)의 60% 이상인 사업 중 조례로 정하는 사업 등</td><td class="num">${fmt0(min9)}</td><td class="num">${fmt(state.total)}</td><td class="num">${(state.total / min9).toFixed(3)}</td><td class="j">${state.total >= min9 ? '조례 확인' : '해당 없음'}</td><td><small>시·도 또는 시·군·구 조례, 환경보전자문위원회 의견에 따름</small></td></tr>`;
    $('#tbl').innerHTML = h;
    const A = ROWS.slice(0, 5).map((r, i) => [r.name, state.rows[i].area]).filter(x => x[1] > 0.005);
    const city = state.ref.area, sumA = A.reduce((s, x) => s + x[1], 0) + city, none = Math.max(0, state.total - sumA);
    $('#notes').innerHTML = `<b>사업계획 면적</b> ${fmt(state.total)}㎡ (EPSG:5186 평면 면적, 올린 도면 합계)<br>
      <b>용도지역 구성</b> ${A.map(x => `${esc(x[0])} ${fmt(x[1])}㎡`).join(', ') || '-'}${city > 0.005 ? `, 도시지역 ${fmt(city)}㎡ (별표 4 제1호 대상 아님)` : ''}${none > 0.5 ? `, 용도지역 자료 없음 ${fmt(none)}㎡` : ''}<br>
      · 판정은 항목별 면적을 최소 대상면적과 단순 비교한 결과입니다. 비고(중복 적용, 합산식, 제외 사업, 50m 이내 추가 승인 등)는 반영하지 않았습니다.<br>
      · 자료: 환경공간정보서비스 토지이용규제 지역·지구도(기후에너지환경부), 브이월드 2D데이터(야생생물 보호구역, 연안 습지보호지역). 지역·지구 경계는 고시 도면과 다를 수 있으니 최종 판단은 토지이용계획확인서·고시로 확인하세요.<br>
      · 시·도 생태·경관보전지역, 준보전산지, 자연유보지역, 광역상수도 호소 상류 1km는 전국 도형 자료가 없어 직접 확인이 필요합니다.`;
    // 범례: 사업지구와 겹치는 항목
    const used = ROWS.filter((r, i) => state.rows[i].area > 0.005);
    legendEl.innerHTML = used.map(r => `<div><i style="background:${r.col}"></i>${esc(r.name)}</div>`).join('');
    legendEl.hidden = !used.length;
    $('#result').hidden = false;
  }
  $('#tbl').addEventListener('input', e => { const i = e.target.dataset.man; if (i == null || !state) return; state.man[i] = e.target.value; clearTimeout(render._t); render._t = setTimeout(() => { const f = document.activeElement && document.activeElement.dataset.man; render(); if (f != null) { const el = document.querySelector(`[data-man="${f}"]`); if (el) { el.focus(); const v = el.value; el.value = ''; el.value = v; } } }, 500); });
  ['qGrass', 'qSmallRiver', 'qHousing'].forEach(id => $('#' + id).addEventListener('change', () => render()));
  $('#btnRun').addEventListener('click', run);
  $('#btnCopy').addEventListener('click', () => {
    const rows = [...$('#tbl').querySelectorAll('tr')].map(tr => [...tr.children].map(td => { const inp = td.querySelector('input'); return (td.innerText + (inp && inp.value ? ' ' + inp.value : '')).replace(/\s+/g, ' ').trim(); }).join('\t'));
    navigator.clipboard.writeText([$('#verdict').innerText.replace(/\n+/g, ' / '), ''].concat(rows).join('\n')).then(() => toast('표를 복사했습니다. 엑셀에 붙여넣으세요.'), () => toast('복사하지 못했습니다.', 'warn'));
  });
  // 키
  $('#vkey').value = vkey();
  $('#keyNote').textContent = vkey() ? '생태자연도 도구에 저장된 키를 씁니다.' : '키가 없으면 배경지도는 OpenStreetMap, 야생생물 보호구역·연안 습지는 조회하지 않습니다.';
  $('#vkey').addEventListener('change', e => { saveKey(e.target.value); setBase(); $('#keyNote').textContent = vkey() ? '저장했습니다.' : ''; });
  if (vkey()) $('#keyCard').open = false;
})();
