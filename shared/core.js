/* =========================================================
 * 储物目录 · 共享数据层与交互组件
 * 三个 Demo 共用：数据模型 / 本地存储 / 拍照压缩 / 搜索 / 表单弹层
 * =======================================================*/
(function (global) {
  'use strict';

  const SD = (global.SD = {});
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* ---------------------------------------------------------
   * 0. 小工具
   * -------------------------------------------------------*/
  const uid = (p) =>
    p + '_' + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-4);

  const esc = (s) => {
    if (s == null) return '';
    let str;
    if (typeof s === 'object') {
      /* 防御：误存对象/数组时不要渲染成 [object Object] */
      str = Array.isArray(s)
        ? s.map((x) => (x && typeof x === 'object' ? (x.name || '') : x)).filter(Boolean).join('、')
        : (s.name || '');
    } else {
      str = String(s);
    }
    return str.replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  };

  const TYPE = {
    space: { label: '空间', icon: 'cabinet' },
    layer: { label: '层', icon: 'layer' },
    drawer: { label: '抽屉', icon: 'drawer' },
    box: { label: '储物箱', icon: 'box' },
    grid: { label: '格子', icon: 'grid' },
    bag: { label: '收纳袋', icon: 'bag' },
  };

  /* 预设物品库：按分类组织，供快捷添加 / 输入联想 / AI 识别结果匹配 */
  const PRESETS = {
    '洗漱卫浴': ['洗发水', '沐浴露', '洗面奶', '牙膏', '牙刷', '漱口水', '牙线', '剃须刀', '毛巾', '浴巾', '洗手液', '肥皂', '卫生纸', '卷纸', '洗衣液', '柔顺剂', '拖鞋'],
    '厨房食品': ['厨房纸', '保鲜膜', '保鲜袋', '洗洁精', '食用油', '食盐', '白糖', '酱油', '醋', '大米', '面粉', '挂面', '罐头', '锅', '碗', '盘子', '筷子', '勺子', '菜刀', '砧板', '水杯', '茶叶', '咖啡'],
    '清洁收纳': ['抽纸', '湿巾', '垃圾袋', '扫把', '拖把', '抹布', '消毒液', '洁厕灵', '衣架', '收纳箱', '衣夹', '除尘纸'],
    '衣物床品': ['T恤', '裤子', '外套', '内衣', '袜子', '睡衣', '被子', '枕头', '床单', '毛毯', '围巾', '帽子'],
    '医药健康': ['创可贴', '退烧药', '感冒药', '肠胃药', '维生素', '体温计', '口罩', '碘伏', '绷带', '眼药水', '防晒霜'],
    '数码工具': ['充电线', '充电头', '数据线', '插排', '电池', '耳机', 'U盘', '螺丝刀', '剪刀', '胶带', '灯泡', '打火机', '充电宝', '网线'],
    '母婴宠物': ['奶粉', '尿不湿', '婴儿湿巾', '狗粮', '猫粮', '宠物零食', '猫砂', '玩具', '奶瓶'],
    '文具办公': ['笔', '笔记本', '文件夹', '便利贴', '订书机', '回形针', '计算器', '信封', '胶带纸'],
  };
  const PRESET_FLAT = Object.keys(PRESETS).reduce((a, cat) => a.concat(PRESETS[cat].map((n) => ({ name: n, cat }))), []);

  const ICONS = {
    camera:
      '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2a1 1 0 0 0 .8-.4l.7-.9a1.6 1.6 0 0 1 1.3-.7h2.9a1.6 1.6 0 0 1 1.3.7l.7.9a1 1 0 0 0 .8.4h1.3A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z"/><circle cx="12" cy="12.5" r="3.4"/>',
    search: '<circle cx="11" cy="11" r="6.4"/><path d="m16 16 4 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>',
    back: '<path d="m15 5-7 7 7 7"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    trash: '<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7"/>',
    edit: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m14.5 7.5 2 2"/>',
    layer: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
    drawer: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M3.5 12h17"/><path d="M10 9h4M10 15h4"/>',
    box: '<path d="M4 8.5 12 5l8 3.5v7L12 19l-8-3.5v-7Z"/><path d="m4 8.5 8 3.6 8-3.6M12 12.1V19"/>',
    cabinet: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M12 3.5v17M8 8h1.5M14.5 8H16"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    bag: '<path d="M5 8h14l-1.2 11.2A2 2 0 0 1 15.8 21H8.2a2 2 0 0 1-2-1.8L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    pin: '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    wand: '<path d="m4 20 11-11M15 4v2M15 18v2M4 9h2M18 9h2M6.5 6.5 8 8M20 4l-9 9"/>',
    move: '<path d="M5 9h14M5 15h14M9 5 5 9l4 4M15 11l4 4-4 4"/>',
    gridPlus: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M17 13.5v7M13.5 17h7"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    user: '<circle cx="12" cy="8.4" r="3.6"/><path d="M4.8 20c0-3.6 3.2-6.5 7.2-6.5s7.2 2.9 7.2 6.5"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5.5V11h-5.5"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    /* 指针单独成组，好让它一格一格地走 */
    clockTick: '<circle cx="12" cy="12" r="8"/><g class="tick"><path d="M12 7.5V12l3 2"/></g>',
    bell: '<path d="M6 10a6 6 0 0 1 12 0c0 3.2 1 4.6 2 5.5H4c1-.9 2-2.3 2-5.5Z"/><path d="M9.6 18.5a2.6 2.6 0 0 0 4.8 0"/>',
    wifiOff: '<path d="M3 3l18 18"/><path d="M8.5 15.5a5 5 0 0 1 6.4-.5"/><path d="M5.3 12.2a10 10 0 0 1 3-2"/><path d="M15.7 10.2a10 10 0 0 1 3 2"/><circle cx="12" cy="19" r="1"/>',
  };

  function icon(name, size) {
    const s = size || 20;
    return (
      '<svg class="ico" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (ICONS[name] || '') + '</svg>'
    );
  }
  SD.icon = icon;

  /* 没有照片的物品用「文字图」代替：名字前两字 + 一枚按名字固定的柔和底色。
     用 SVG 是为了在大卡（120px）和小格（30px）里都能等比缩放，不糊。 */
  const TILE_TINTS = ['#37302a', '#2f322e', '#33303a', '#2b3336', '#3a2f2f', '#312e35'];
  function textTile(name) {
    const label = Array.from(String(name || '').replace(/\s+/g, '')).slice(0, 2).join('');
    if (!label) return icon('box', 18);
    let h = 0;
    for (let i = 0; i < String(name).length; i++) h = (h * 31 + String(name).charCodeAt(i)) % 997;
    const tint = TILE_TINTS[h % TILE_TINTS.length];
    return '<svg class="ttile" viewBox="0 0 100 100" aria-hidden="true">' +
      '<rect width="100" height="100" fill="' + tint + '"/>' +
      '<text x="50" y="51" text-anchor="middle" dominant-baseline="central"' +
        ' font-size="' + (label.length > 1 ? 38 : 46) + '" fill="#d3c9bc" font-weight="600"' +
        ' letter-spacing="1">' + esc(label) + '</text></svg>';
  }
  SD.textTile = textTile;

  /* 坐标裁剪缩略图：按物品框从空间照片里裁一块正方形取景，让物品尽量落在正中。
     照片是横是竖、比例多少，决定取景框在像素空间里的形状，所以必须先知道真实宽高比。
     比例未知时先藏起来（crop-wait），图片一加载完立刻按真实比例校正，不会闪一下错位。
     取景框按照片比例输出，容器上的 object-fit 因此不会产生二次裁切。
     取景规则分两步：
     1) 留白按物品长宽比分级——越细长留白越少，主体在 40px 小格里也能占满；
     2) 能「完全居中」就居中：把取景框缩到刚好不越出照片（前提是缩完仍装得下整个主体）；
        主体贴着照片边、缩不进去时才保持原尺寸居中，允许最多 10% 越界，越界处虚化垫底。 */
  const photoAspects = new Map();
  /* 照片是 data URL（几十 KB），整串当 key 太占内存；取长度 + 头中尾片段做指纹，
     头段各 JPEG 都一样，所以中段和尾段才是区分的关键 */
  const photoKey = (src) =>
    src.length + ':' + src.slice(0, 32) + ':' + src.slice((src.length / 2) | 0, ((src.length / 2) | 0) + 32) +
    ':' + src.slice(-32);

  function cropBox(box, aspect) {
    const a = aspect > 0 ? aspect : 1.5;                 /* 照片宽/高 */
    const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
    const x0 = clamp01(Math.min(box[0], box[2]));
    const x1 = clamp01(Math.max(box[0], box[2]));
    const y0 = clamp01(Math.min(box[1], box[3]));
    const y1 = clamp01(Math.max(box[1], box[3]));
    /* 统一换算成「高度单位」：照片宽 = a，高 = 1 */
    const bw = Math.max((x1 - x0) * a, 0.04 * Math.min(a, 1));
    const bh = Math.max(y1 - y0, 0.04 * Math.min(a, 1));
    const long = Math.max(bw, bh);
    const short = Math.min(bw, bh);
    const ratio = long / Math.max(short, 1e-6);
    /* 留白跟着长宽比走：细长的东西（门、窗帘、线）几乎不额外留白 */
    const pad = ratio >= 3 ? 1.04 : (ratio >= 1.6 ? 1.09 : 1.15);
    const want = Math.max(0.02, Math.min(long * pad, Math.min(a, 1)));
    const cx = (x0 + x1) / 2 * a;
    const cy = (y0 + y1) / 2;
    /* 完全居中的最大边长：中心到最近一条照片边的两倍 */
    const fit = 2 * Math.min(cx, a - cx, cy, 1 - cy);
    if (fit >= long) {
      /* 缩到不越界也还装得下整个主体，就让主体严格居中、没有虚化边 */
      const side = Math.min(want, fit);
      return { a, side, left: cx - side / 2, top: cy - side / 2, over: false };
    }
    /* 主体贴着照片边，缩不进去：保持原尺寸居中，越界最多 10% 用虚化垫底 */
    const side = want;
    const tol = side * 0.1;
    const left = Math.min(Math.max(cx - side / 2, -tol), Math.max(0, a - side) + tol);
    const top = Math.min(Math.max(cy - side / 2, -tol), Math.max(0, 1 - side) + tol);
    const over = left < -1e-6 || top < -1e-6 || left + side > a + 1e-6 || top + side > 1 + 1e-6;
    return { a, side, left, top, over };
  }

  function cropStyle(c, aspect) {
    const k = c || cropBox([0, 0, 1, 1], aspect);
    return 'width:' + (k.a / k.side * 100) + '%;height:' + (100 / k.side) + '%;' +
      'left:' + (-k.left / k.side * 100) + '%;top:' + (-k.top / k.side * 100) + '%;';
  }

  /* 越界垫底用内联样式，否则各容器的 `img { width:100% }` 会盖掉它 */
  const BG_STYLE = 'position:absolute;inset:-10%;width:120%;height:120%;max-width:none;' +
    'object-fit:cover;filter:blur(9px) brightness(.7) saturate(.8);';

  function cropImg(photo, box, cls) {
    const aspect = photoAspects.get(photoKey(photo)) || 0;
    const c = aspect ? cropBox(box, aspect) : null;
    const bg = c && c.over
      ? '<img class="crop-bg" src="' + photo + '" alt="" aria-hidden="true" style="' + BG_STYLE + '">'
      : '';
    return bg + '<img class="' + (cls || '') + (c ? '' : ' crop-wait') + '" src="' + photo + '" alt=""' +
      ' data-crop="' + box.join(',') + '" style="' + cropStyle(c, aspect) + '">';
  }
  SD.cropImg = cropImg;

  /* 图片 load 不冒泡，用捕获阶段统一兜住所有裁剪图 */
  document.addEventListener('load', (e) => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.dataset || !img.dataset.crop) return;
    if (!img.naturalWidth || !img.naturalHeight) return;
    const aspect = img.naturalWidth / img.naturalHeight;
    photoAspects.set(photoKey(img.getAttribute('src')), aspect);
    const c = cropBox(img.dataset.crop.split(',').map(Number), aspect);
    img.style.cssText = cropStyle(c, aspect);
    img.classList.remove('crop-wait');

    const holder = img.parentElement;
    if (!holder) return;
    const bg = holder.firstElementChild;
    const hasBg = bg && bg !== img && bg.classList.contains('crop-bg');
    if (c.over && !hasBg) {
      const el = document.createElement('img');
      el.className = 'crop-bg';
      el.src = img.getAttribute('src');
      el.alt = '';
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = BG_STYLE;
      holder.insertBefore(el, img);
    } else if (!c.over && hasBg) {
      bg.remove();
    }
  }, true);
  /* 加载失败就别一直藏着，按兜底比例显示 */
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG' && img.dataset && img.dataset.crop) img.classList.remove('crop-wait');
  }, true);

  /* ---------------------------------------------------------
   * 1. 示意照片（用 SVG 生成，离线也能看到“照片”）
   * -------------------------------------------------------*/
  const svgData = (s) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);

  function frame(inner, bg1, bg2, defs) {
    return svgData(
      '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700">' +
        '<defs>' +
        '<linearGradient id="bg" x1="0" y1="0" x2=".35" y2="1">' +
        '<stop offset="0" stop-color="' + bg1 + '"/><stop offset="1" stop-color="' + bg2 + '"/></linearGradient>' +
        '<filter id="gr"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" stitchTiles="stitch"/>' +
        '<feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".08"/></feComponentTransfer></filter>' +
        (defs || '') +
        '</defs>' +
        '<rect width="900" height="700" fill="url(#bg)"/>' +
        inner +
        '<rect width="900" height="700" filter="url(#gr)"/>' +
        '</svg>'
    );
  }


  /* ---------------------------------------------------------
   * 2. 种子数据
   * -------------------------------------------------------*/
  function seed() {
    /* 首次打开是空的，用户自己拍第一张照片开始 */
    return { v: 1, nodes: [], createdAt: Date.now() };
  }

  /* ---------------------------------------------------------
   * 3. 存储（IndexedDB，失败自动回退 localStorage）
   * -------------------------------------------------------*/
  const DB_NAME = 'storage-directory';
  const STORE = 'kv';
  const LS_KEY = 'sd_state_v1';
  let _db = null;
  let _dbBroken = false;

  function openDB() {
    return new Promise((resolve, reject) => {
      if (_db) return resolve(_db);
      if (_dbBroken || !global.indexedDB) return reject(new Error('no idb'));
      let settled = false;
      const fail = (e) => { if (!settled) { settled = true; _dbBroken = true; reject(e); } };
      // 隐私模式 / 无头浏览器里 open 可能永远不回调，1.2s 后回退到 localStorage
      const timer = setTimeout(() => fail(new Error('idb timeout')), 1200);
      const req = global.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
        } catch (e) { /* ignore */ }
      };
      req.onsuccess = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        _db = req.result;
        resolve(_db);
      };
      req.onerror = () => { clearTimeout(timer); fail(req.error || new Error('idb')); };
      req.onblocked = () => { clearTimeout(timer); fail(new Error('blocked')); };
    });
  }

  async function readRaw() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('read timeout')), 1500);
        const tx = db.transaction(STORE, 'readonly');
        const rq = tx.objectStore(STORE).get('state');
        rq.onsuccess = () => { clearTimeout(timer); resolve(rq.result || null); };
        rq.onerror = () => { clearTimeout(timer); reject(rq.error); };
      });
    } catch (e) {
      try {
        const raw = global.localStorage.getItem(LS_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e2) {
        return null;
      }
    }
  }

  async function writeRaw(state) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('write timeout')), 2000);
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(state, 'state');
        tx.oncomplete = () => { clearTimeout(timer); resolve(); };
        tx.onerror = () => { clearTimeout(timer); reject(tx.error); };
        tx.onabort = () => { clearTimeout(timer); reject(tx.error || new Error('abort')); };
      });
    } catch (e) {
      try {
        global.localStorage.setItem(LS_KEY, JSON.stringify(state));
      } catch (e2) {
        UI.toast('本地存储已满，请删掉一些照片');
      }
    }
  }

  let state = { v: 1, nodes: [] };
  let saveTimer = null;
  /* 后端是否已配置 AI。缓存 + 短期失效：避免每次识别都探测，也不会一次失败就永久关闭 */
  let aiReady = false;
  let aiProbeAt = 0;             // 上次探测时间戳，0 表示从未探测
  let aiProbePromise = null;     // 并发调用时复用同一次探测
  const AI_PROBE_TTL = 60000;    // 探测结果有效期 1 分钟

  function probeAi(force) {
    if (!force && aiProbeAt && Date.now() - aiProbeAt < AI_PROBE_TTL) {
      return Promise.resolve(aiReady);
    }
    if (aiProbePromise) return aiProbePromise;
    aiProbePromise = fetch('/api/health', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((h) => { aiReady = !!(h && h.ai); aiProbeAt = Date.now(); return aiReady; })
      .catch(() => { aiReady = false; aiProbeAt = Date.now(); return false; })
      .finally(() => { aiProbePromise = null; });
    return aiProbePromise;
  }
  SD.probeAi = probeAi;

  /* ---------------------------------------------------------
   * 3.5 云端同步（同源 /api/state；不可用时静默退回纯本地）
   * -------------------------------------------------------*/
  const SYNC_URL = '/api/state';
  let syncDisabled = false;      // 401/404 时判定后端不可用，停止重试
  let applyingRemote = false;    // 避免把刚拉下来的状态又推回去
  let pushTimer = null;

  async function pullRemote(notify) {
    if (syncDisabled) return false;
    try {
      const res = await fetch(SYNC_URL, {
        method: 'GET', headers: { Accept: 'application/json' }, credentials: 'same-origin'
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 404) syncDisabled = true;
        return false;
      }
      const data = await res.json();
      const remote = data && data.state;
      if (!remote || !Array.isArray(remote.nodes)) {
        if (state.nodes.length) schedulePush(0);
        return false;
      }
      const remoteTs = Number(data.updatedAt || remote.updatedAt || 0);
      const localTs = Number(state.updatedAt || 0);
      if (remoteTs > localTs || !state.nodes.length) {
        applyingRemote = true;
        state = remote;
        state.updatedAt = remoteTs;
        await writeRaw(JSON.parse(JSON.stringify(state)));
        applyingRemote = false;
        if (notify !== false) document.dispatchEvent(new CustomEvent('sd:change'));
        return true;
      }
      if (localTs > remoteTs) schedulePush(0);
    } catch (e) {
      /* 离线或没有后端：保持本地数据即可 */
    }
    return false;
  }

  async function pushRemote() {
    if (syncDisabled || applyingRemote) return false;
    try {
      const res = await fetch(SYNC_URL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ state, updatedAt: Number(state.updatedAt || 0) }),
      });
      if (!res.ok && (res.status === 401 || res.status === 404)) syncDisabled = true;
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  function schedulePush(delay) {
    if (syncDisabled || applyingRemote) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushTimer = null; pushRemote(); }, delay == null ? 800 : delay);
  }

  SD.sync = {
    status: () => (syncDisabled ? 'local' : 'cloud'),
    pull: () => pullRemote(true),
    push: () => pushRemote(),
  };

  function persist() {
    saveTimer = null;
    state.updatedAt = Date.now();
    writeRaw(JSON.parse(JSON.stringify(state)));
  }

  function commit() {
    state.updatedAt = Date.now();
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 220);
    schedulePush();
    document.dispatchEvent(new CustomEvent('sd:change'));
  }

  /* ---------------------------------------------------------
   * 4. 数据模型
   * 统一树：space 为根节点，其余 layer / drawer / box / grid / bag
   * -------------------------------------------------------*/
  SD.TYPE = TYPE;
  SD.esc = esc;
  SD.uid = uid;
  SD.PRESETS = PRESETS;
  /* 输入联想：按名称前缀/包含匹配预设，最多返回 limit 个 */
  SD.suggest = function (q, limit) {
    const s = String(q || '').trim().toLowerCase();
    if (!s) return [];
    const starts = [], contains = [];
    PRESET_FLAT.forEach((p) => {
      const n = p.name.toLowerCase();
      if (n.indexOf(s) === 0) starts.push(p);
      else if (n.indexOf(s) > 0) contains.push(p);
    });
    const uniq = [];
    const seen = {};
    (starts.concat(contains)).forEach((p) => {
      if (!seen[p.name]) { seen[p.name] = 1; uniq.push(p); }
    });
    return uniq.slice(0, limit || 8);
  };

  SD.aiReady = () => aiReady;

  SD.init = async function () {
    /* 先探测 AI 可用性：不依赖 /api/state 下载完，打开就能拍照识别 */
    probeAi(true);
    const raw = await readRaw();
    if (raw && Array.isArray(raw.nodes) && raw.nodes.length) {
      state = raw;
    } else {
      state = seed();
      state.updatedAt = Date.now();
      persist();
    }
    await pullRemote(false);
    await probeAi();
    return state;
  };

  SD.reset = async function () {
    state = seed();
    await writeRaw(state);
    commit();
  };

  /* ---------------------------------------------------------
   * 4.0.5 备份：导出 / 恢复
   * -------------------------------------------------------*/
  SD.exportPayload = function () {
    return {
      app: 'storage-directory',
      kind: 'backup',
      v: 1,
      exportedAt: Date.now(),
      state: JSON.parse(JSON.stringify(state)),
    };
  };

  /* 平铺成一张表，方便用 Excel / 号码表打开 */
  SD.exportCSV = function () {
    const cell = (v) => {
      let s = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(s)) s = "'" + s; /* 防 Excel 公式注入 */
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const rows = [['位置', '物品', '数量', '到期日', '归属', '备注', '标注数']];
    state.nodes.forEach((n) => {
      (n.items || []).forEach((it) => {
        rows.push([
          SD.pathText(n.id),
          it.name,
          it.qty || 1,
          it.expireAt || '',
          SD.belongLabel(it.belong),
          it.note || '',
          SD.marksOf(n, it).length,
        ]);
      });
    });
    return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
  };

  /* 用备份整体替换当前数据；返回是否成功 */
  SD.restore = function (payload) {
    const src = payload && payload.state && Array.isArray(payload.state.nodes) ? payload.state : payload;
    if (!src || !Array.isArray(src.nodes)) return false;
    const next = Object.assign({}, src, { v: 1, updatedAt: Date.now() });
    if (!Array.isArray(next.rooms)) next.rooms = [];
    state = next;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    persist();
    schedulePush(0);
    document.dispatchEvent(new CustomEvent('sd:change'));
    return true;
  };

  SD.all = () => state.nodes.slice();

  /* ---------------------------------------------------------
   * 4.1 房间：空间的归属标签（存 state.rooms，空间节点带 roomId）
   * -------------------------------------------------------*/
  SD.rooms = () => {
    if (!Array.isArray(state.rooms)) state.rooms = [];
    return state.rooms.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  };

  SD.getRoom = (id) => (state.rooms || []).find((r) => r.id === id) || null;

  SD.addRoom = function (name) {
    if (!Array.isArray(state.rooms)) state.rooms = [];
    const room = {
      id: uid('rm'),
      name: String(name || '新房间').trim() || '新房间',
      order: state.rooms.length,
      createdAt: Date.now(),
    };
    state.rooms.push(room);
    commit();
    return room;
  };

  SD.updateRoom = function (id, patch) {
    const r = SD.getRoom(id);
    if (!r) return;
    Object.assign(r, patch);
    commit();
    return r;
  };

  /* 删除房间：房间下的空间变为「未分配」，不删空间本身 */
  SD.removeRoom = function (id) {
    state.rooms = (state.rooms || []).filter((r) => r.id !== id);
    state.nodes.forEach((n) => { if (n.roomId === id) n.roomId = null; });
    commit();
  };

  /* 按房间分组空间：返回 [{ room, spaces }]，未分配放最后 */
  SD.spacesByRoom = function () {
    const rooms = SD.rooms();
    const spaces = SD.spaces();
    const groups = rooms.map((r) => ({
      room: r,
      spaces: spaces.filter((s) => s.roomId === r.id),
    }));
    const unassigned = spaces.filter((s) => !s.roomId || !SD.getRoom(s.roomId));
    if (unassigned.length) groups.push({ room: null, spaces: unassigned });
    return groups;
  };

  SD.get = (id) => state.nodes.find((n) => n.id === id) || null;

  /* ---------------------------------------------------------
   * 4.0 照片：一个单元可以有多张（每拍一张都留着，绝不丢）
   * node.photo 是封面（第一张），node.photos 存全部；物品的 box 坐标
   * 只对它自己那张照片有效，所以带 photoId。旧数据没有 photos/photoId，
   * 统一按「坐标相对封面 node.photo」处理。
   * -------------------------------------------------------*/
  SD.photos = function (node) {
    if (!node) return [];
    if (Array.isArray(node.photos) && node.photos.length) return node.photos.slice();
    return node.photo ? [{ id: '', data: node.photo, createdAt: node.createdAt || 0 }] : [];
  };

  /* 某件物品的坐标是哪张照片上的：多标记时取第一条；否则看 photoId，再退回封面 */
  SD.photoOf = function (node, item) {
    if (!node) return '';
    const pid = item && Array.isArray(item.marks) && item.marks.length
      ? item.marks[0].photoId
      : (item && item.photoId);
    if (pid) {
      const p = (Array.isArray(node.photos) ? node.photos : []).find((x) => x.id === pid);
      if (p) return p.data;
    }
    return node.photo || '';
  };

  /* 物品的主标记 {photo, box}：多标记取第一条，没有坐标返回 null */
  SD.markOf = function (node, item) {
    const list = SD.marksOf(node, item);
    return list.length ? list[0] : null;
  };

  /* 往单元里加一张照片；单元还没有封面时，这张顺带成为封面。相同照片不重复存 */
  SD.addNodePhoto = function (nodeId, data) {
    const n = SD.get(nodeId);
    if (!n || !data) return null;
    if (!Array.isArray(n.photos)) {
      n.photos = n.photo
        ? [{ id: uid('ph'), data: n.photo, createdAt: n.createdAt || Date.now() }]
        : [];
    }
    const same = n.photos.find((p) => p.data === data);
    if (same) {
      if (!n.photo) n.photo = data;
      commit();
      return same;
    }
    const rec = { id: uid('ph'), data: data, createdAt: Date.now() };
    n.photos.push(rec);
    if (!n.photo) n.photo = data;
    commit();
    return rec;
  };

  /* 物品自己的照片：可多张（item.photos），item.photo 是封面 */
  SD.itemPhotos = function (item) {
    if (!item) return [];
    if (Array.isArray(item.photos) && item.photos.length) return item.photos.slice();
    return item.photo ? [{ id: '', data: item.photo, createdAt: item.createdAt || 0 }] : [];
  };
  SD.addItemPhoto = function (ownerId, itemId, data) {
    const n = SD.get(ownerId);
    if (!n || !data) return null;
    const it = (n.items || []).find((x) => x.id === itemId);
    if (!it) return null;
    if (!Array.isArray(it.photos)) {
      it.photos = it.photo ? [{ id: uid('ph'), data: it.photo, createdAt: it.createdAt || Date.now() }] : [];
    }
    const same = it.photos.find((p) => p.data === data);
    if (same) { if (!it.photo) it.photo = data; commit(); return same; }
    const rec = { id: uid('ph'), data: data, createdAt: Date.now() };
    it.photos.push(rec);
    if (!it.photo) it.photo = data;
    commit();
    return rec;
  };

  /* 房间照片：房间是 state.rooms 里的记录，也可多张 */
  SD.roomPhotos = function (room) {
    if (!room) return [];
    if (Array.isArray(room.photos) && room.photos.length) return room.photos.slice();
    return room.photo ? [{ id: '', data: room.photo, createdAt: room.createdAt || 0 }] : [];
  };
  SD.addRoomPhoto = function (roomId, data) {
    if (!Array.isArray(state.rooms)) state.rooms = [];
    const r = state.rooms.find((x) => x.id === roomId);
    if (!r || !data) return null;
    if (!Array.isArray(r.photos)) {
      r.photos = r.photo ? [{ id: uid('ph'), data: r.photo, createdAt: r.createdAt || Date.now() }] : [];
    }
    const same = r.photos.find((p) => p.data === data);
    if (same) { if (!r.photo) r.photo = data; commit(); return same; }
    const rec = { id: uid('ph'), data: data, createdAt: Date.now() };
    r.photos.push(rec);
    if (!r.photo) r.photo = data;
    commit();
    return rec;
  };

  /* 一件物品可能在多张照片上都被标过：marks=[{photoId,box}]。
     旧数据只有单个 box/photoId，统一折成一条。返回 [{photoId, photo, box}] */
  SD.marksOf = function (node, item) {
    if (!node || !item) return [];
    const out = [];
    const photoOfId = (pid) => {
      if (!pid) return node.photo || '';
      const p = (Array.isArray(node.photos) ? node.photos : []).find((x) => x.id === pid);
      return p ? p.data : (node.photo || '');
    };
    const add = (pid, box) => {
      if (!box) return;
      const photo = photoOfId(pid);
      if (photo) out.push({ photoId: pid || '', photo: photo, box: box });
    };
    if (Array.isArray(item.marks) && item.marks.length) {
      item.marks.forEach((m) => add(m.photoId, m.box));
    } else {
      add(item.photoId, item.box);
    }
    return out;
  };

  /* 给物品补一条标注；同一张照片同一坐标不重复 */
  SD.addItemMark = function (ownerId, itemId, photoId, box) {
    const n = SD.get(ownerId);
    if (!n || !box) return;
    const it = (n.items || []).find((x) => x.id === itemId);
    if (!it) return;
    const list = Array.isArray(it.marks) ? it.marks.slice() : [];
    if (!list.length && it.box) list.push({ photoId: it.photoId || '', box: it.box });
    const key = (photoId || '') + '|' + box.join(',');
    if (!list.some((m) => (m.photoId || '') + '|' + m.box.join(',') === key)) {
      list.push({ photoId: photoId || '', box: box });
    }
    it.marks = list;
    if (!it.box) { it.box = box; if (photoId) it.photoId = photoId; }
    commit();
  };

  /* 手动补标：同名物品就给它多记一处（同照片上改位置而不是叠两条），
     没有同名就新建一件。返回落库后的物品 */
  SD.addManualMark = function (ownerId, mark) {
    const n = SD.get(ownerId);
    if (!n || !mark || !mark.name || !mark.box) return null;
    const name = String(mark.name).trim();
    const key = name.toLowerCase();
    const pid = mark.photoId || '';
    const exist = (n.items || []).find((x) => (x.name || '').trim().toLowerCase() === key);
    if (!exist) return SD.addItem(ownerId, { name: name, box: mark.box, photoId: pid });
    /* 同一张照片上已经标过这件东西：把旧位置换成新位置 */
    const i = SD.marksOf(n, exist).findIndex((m) => (m.photoId || '') === pid);
    if (i >= 0) SD.removeItemMark(ownerId, exist.id, i);
    SD.addItemMark(ownerId, exist.id, pid, mark.box);
    return exist;
  };

  SD.spaces = () =>
    state.nodes.filter((n) => !n.parentId).sort((a, b) => a.order - b.order);

  SD.children = (id) =>
    state.nodes.filter((n) => n.parentId === id).sort((a, b) => a.order - b.order);

  SD.path = function (id) {
    const out = [];
    let n = SD.get(id);
    let guard = 0;
    while (n && guard++ < 20) {
      out.unshift(n);
      n = n.parentId ? SD.get(n.parentId) : null;
    }
    return out;
  };

  SD.pathText = (id) => SD.path(id).map((n) => n.name).join(' › ');

  /* 兼容传 node 对象或 id 字符串两种写法 */
  const asNode = (n) => (typeof n === 'string' ? SD.get(n) : n);

  SD.countItems = function (target) {
    const node = asNode(target);
    if (!node) return 0;
    let c = node.items ? node.items.length : 0;
    SD.children(node.id).forEach((ch) => { c += SD.countItems(ch); });
    return c;
  };

  SD.countUnits = function (target) {
    const node = asNode(target);
    if (!node) return 0;
    let c = 0;
    SD.children(node.id).forEach((ch) => { c += 1 + SD.countUnits(ch); });
    return c;
  };

  SD.unitSummary = function (node) {
    const kids = SD.children(node.id);
    const parts = [];
    if (kids.length) parts.push(kids.length + ' 个分区');
    parts.push(SD.countItems(node) + ' 件物品');
    return parts.join(' · ');
  };

  SD.addNode = function (data) {
    const parentId = data.parentId || null;
    const siblings = state.nodes.filter((n) => n.parentId === parentId);
    const node = {
      id: uid('n'),
      parentId,
      type: data.type || 'layer',
      name: data.name || '未命名',
      photo: data.photo || '',
      note: data.note || '',
      items: [],
      order: siblings.length ? Math.max.apply(null, siblings.map((s) => s.order)) + 1 : 0,
      createdAt: Date.now(),
    };
    if (data.roomId) node.roomId = data.roomId;
    /* 照片：封面之外的历史照片也一起存下来，一张都不丢 */
    const seed = Array.isArray(data.photos) && data.photos.length
      ? data.photos.filter(Boolean)
      : (data.photo ? [data.photo] : []);
    if (seed.length) {
      node.photos = seed.map((d) => ({ id: uid('ph'), data: d, createdAt: node.createdAt }));
      node.photo = seed[0];
    }
    if (data.draft) {
      node.draft = true;
      node.aiState = data.aiState || 'pending';
      node.aiItems = data.aiItems || [];
      if (data.aiJobId) node.aiJobId = data.aiJobId;
    }
    state.nodes.push(node);
    commit();
    return node;
  };

  /* 用一组照片（按顺序，第一张封面）同步单元的 photos。
     用户主动删掉的照片连同它上面的标记一起删（坐标只对那张照片有效，
     硬绑到别的照片会裁错位置）；物品本身保留，只是少了那个位置的标记。 */
  SD.syncNodePhotos = function (nodeId, dataList) {
    const n = SD.get(nodeId);
    if (!n) return;
    const want = (dataList || []).filter(Boolean);
    if (!Array.isArray(n.photos)) {
      n.photos = n.photo ? [{ id: uid('ph'), data: n.photo, createdAt: n.createdAt || Date.now() }] : [];
    }
    const byData = new Map(n.photos.map((p) => [p.data, p]));
    const next = [];
    want.forEach((d) => {
      let p = byData.get(d);
      if (!p) { p = { id: uid('ph'), data: d, createdAt: Date.now() }; n.photos.push(p); }
      if (!next.includes(p)) next.push(p);
    });
    const gone = new Set(n.photos.filter((p) => !next.includes(p)).map((p) => p.id));
    /* 先按原始 photoId 清掉被删照片上的标记，再换 n.photos（否则 marksOf 已解析不到被删那张） */
    if (gone.size) {
      (n.items || []).forEach((it) => {
        const marks = SD.marksOf(n, it).map((m) => ({ photoId: m.photoId || '', box: m.box }));
        if (!marks.length) return;
        const kept = marks.filter((m) => !gone.has(m.photoId));
        if (kept.length === marks.length) return;
        if (!kept.length) {
          delete it.marks; delete it.box; delete it.photoId;
        } else {
          it.marks = kept;
          it.box = kept[0].box;
          if (kept[0].photoId) it.photoId = kept[0].photoId; else delete it.photoId;
        }
      });
    }
    n.photos = next;
    n.photo = next.length ? next[0].data : '';
    commit();
    return n;
  };

  SD.updateNode = function (id, patch) {
    const n = SD.get(id);
    if (!n) return;
    /* 表单里带了照片数组：以它为准同步（新增/删封面/换顺序都走这里） */
    if (patch && Array.isArray(patch.photos)) {
      const list = patch.photos.filter(Boolean);
      const p = Object.assign({}, patch);
      delete p.photos;
      Object.assign(n, p);
      SD.syncNodePhotos(id, list);
      return n;
    }
    /* 换封面时把新照片也收进 photos，旧照片不丢（历史照片仍可被物品坐标引用）。
       旧物品的坐标原本相对旧封面，这里顺手把它们绑到旧封面上，换封面后不会裁错 */
    if (patch && typeof patch.photo === 'string' && patch.photo && patch.photo !== n.photo) {
      if (!Array.isArray(n.photos)) {
        n.photos = n.photo ? [{ id: uid('ph'), data: n.photo, createdAt: n.createdAt || Date.now() }] : [];
      }
      const old = n.photos.find((p) => p.data === n.photo);
      if (old) {
        (n.items || []).forEach((it) => {
          if (it.box && !it.photoId) it.photoId = old.id;
        });
      }
      if (!n.photos.some((p) => p.data === patch.photo)) {
        n.photos.push({ id: uid('ph'), data: patch.photo, createdAt: Date.now() });
      }
    }
    Object.assign(n, patch);
    commit();
    return n;
  };

  /* 统计某单元子树：直接子单元数 / 全部子单元数 /物品数（供删除前二次确认展示） */
  SD.subtreeStats = function (id) {
    const node = SD.get(id);
    if (!node) return { childUnits: 0, allUnits: 0, items: 0 };
    const direct = SD.children(id);
    return {
      childUnits: direct.length,
      allUnits: SD.countUnits(id),
      items: SD.countItems(id),
    };
  };

  SD.removeNode = function (id) {
    const kill = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      state.nodes.forEach((n) => {
        if (n.parentId && kill.has(n.parentId) && !kill.has(n.id)) { kill.add(n.id); grew = true; }
      });
    }
    state.nodes = state.nodes.filter((n) => !kill.has(n.id));
    commit();
  };

  SD.moveNode = function (id, dir) {
    const n = SD.get(id);
    if (!n) return;
    const sib = state.nodes.filter((x) => x.parentId === n.parentId).sort((a, b) => a.order - b.order);
    const i = sib.findIndex((x) => x.id === id);
    const j = i + dir;
    if (j < 0 || j >= sib.length) return;
    const a = sib[i], b = sib[j];
    const tmp = a.order; a.order = b.order; b.order = tmp;
    commit();
  };

  SD.addItem = function (ownerId, data) {
    const n = SD.get(ownerId);
    if (!n) return null;
    const item = {
      id: uid('it'),
      name: data.name || '未命名',
      qty: data.qty == null ? 1 : data.qty,
      note: data.note || '',
      photo: data.photo || '',
      createdAt: Date.now(),
    };
    if (data.box) item.box = data.box;
    if (data.box && data.photoId) item.photoId = data.photoId;
    if (data.expireAt) item.expireAt = data.expireAt;
    if (Array.isArray(data.marks) && data.marks.length) item.marks = data.marks;
    if (Array.isArray(data.photos) && data.photos.length) item.photos = data.photos;
    if (data.belong && data.belong !== 'shared') item.belong = data.belong;
    n.items = n.items || [];
    n.items.push(item);
    commit();
    return item;
  };

  /* 到期日存 'YYYY-MM-DD'，按本地日历算还剩几天（0 = 今天，负 = 已过期） */
  SD.daysUntil = function (ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    if (!m) return null;
    const then = new Date(+m[1], +m[2] - 1, +m[3]);
    if (isNaN(then.getTime())) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((then - today) / 86400000);
  };

  /* 临期清单：默认 30 天内到期 + 已过期，按剩余天数升序 */
  SD.expiringList = function (days) {
    const limit = days == null ? 30 : days;
    const out = [];
    state.nodes.forEach((n) => {
      (n.items || []).forEach((it) => {
        const d = SD.daysUntil(it.expireAt);
        if (d == null || d > limit) return;
        out.push({ node: n, item: it, days: d, path: SD.path(n.id) });
      });
    });
    return out.sort((a, b) => a.days - b.days);
  };

  SD.expireText = function (days) {
    if (days == null) return '';
    if (days < 0) return '已过期 ' + (-days) + ' 天';
    if (days === 0) return '今天到期';
    if (days === 1) return '明天到期';
    return days + ' 天后到期';
  };

  /* 'YYYY-MM-DD' → '2026年11月30日' */
  SD.ymdText = function (ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    if (!m) return String(ymd || '');
    return m[1] + '年' + (+m[2]) + '月' + (+m[3]) + '日';
  };

  SD.updateItem = function (ownerId, itemId, patch) {
    const n = SD.get(ownerId);
    if (!n || !n.items) return;
    const it = n.items.find((x) => x.id === itemId);
    if (!it) return;
    Object.assign(it, patch);
    /* 「共用」是默认值，不落库，省得每条都多一个字段 */
    if ('belong' in patch && (!patch.belong || patch.belong === 'shared')) delete it.belong;
    /* 到期日清空就删掉字段，别留空串 */
    if ('expireAt' in patch && !patch.expireAt) delete it.expireAt;
    commit();
  };

  /* 删掉物品的某一条标记（多照片上分别标过时，可逐条去掉） */
  SD.removeItemMark = function (ownerId, itemId, index) {
    const n = SD.get(ownerId);
    if (!n) return;
    const it = (n.items || []).find((x) => x.id === itemId);
    if (!it) return;
    const list = SD.marksOf(n, it).map((m) => ({ photoId: m.photoId || '', box: m.box }));
    list.splice(index, 1);
    if (!list.length) {
      delete it.marks; delete it.box; delete it.photoId;
    } else {
      it.marks = list;
      it.box = list[0].box;
      if (list[0].photoId) it.photoId = list[0].photoId; else delete it.photoId;
    }
    commit();
  };

  SD.removeItem = function (ownerId, itemId) {
    const n = SD.get(ownerId);
    if (!n || !n.items) return;
    n.items = n.items.filter((x) => x.id !== itemId);
    commit();
  };

  /* 批量添加物品（预设多选 / AI 识图结果一次入库）
     每项可为字符串或 { name, qty, note, photo, box, photoId }；
     box=[x1,y1,x2,y2] 归一化坐标，photoId 说明坐标是哪张照片上的 */
  SD.addItems = function (ownerId, names) {
    const n = SD.get(ownerId);
    if (!n) return 0;
    n.items = n.items || [];
    let added = 0;
    (names || []).forEach((raw) => {
      const name = String(raw && raw.name != null ? raw.name : raw || '').trim();
      if (!name) return;
      const obj = raw && typeof raw === 'object' ? raw : {};
      const qty = obj.qty ? Math.max(1, parseInt(obj.qty, 10) || 1) : 1;
      const exist = n.items.find((x) => nameKey(x.name) === nameKey(name));
      if (exist) {
        exist.qty = (exist.qty || 1) + qty;
        /* 同名再被标到别的照片上：坐标累积成多标记，不覆盖旧位置 */
        if (obj.box) {
          if (!exist.box) {
            exist.box = obj.box;
            if (obj.photoId) exist.photoId = obj.photoId;
          }
          const marks = Array.isArray(exist.marks) ? exist.marks.slice() : [];
          if (!marks.length && exist.box) marks.push({ photoId: exist.photoId || '', box: exist.box });
          const key = (obj.photoId || '') + '|' + obj.box.join(',');
          if (!marks.some((m) => (m.photoId || '') + '|' + m.box.join(',') === key)) {
            marks.push({ photoId: obj.photoId || '', box: obj.box });
          }
          if (marks.length > 1) exist.marks = marks;
        }
      } else {
        const item = {
          id: uid('it'), name, qty, note: obj.note || '',
          photo: obj.photo || '', createdAt: Date.now(),
        };
        if (obj.box) {
          item.box = obj.box;
          if (obj.photoId) item.photoId = obj.photoId;
        }
        if (Array.isArray(obj.photos) && obj.photos.length) item.photos = obj.photos;
        if (obj.belong && obj.belong !== 'shared') item.belong = obj.belong;
        n.items.push(item);
        added += 1;
      }
    });
    if (added) commit();
    return added;
  };

  /* 物品名归一。nameKey 只折叠空白和大小写（判断是不是同一件）；
     baseKey 再剥掉末尾的颜色后缀（如「冬被-黑色」→「冬被」），给识图的近似匹配用。 */
  const COLOR_WORDS = ['黑色', '白色', '灰色', '米色', '棕色', '红色', '橙色', '黄色',
    '绿色', '蓝色', '紫色', '粉色', '银色', '金色'];
  const COLOR_RE = new RegExp('[-_－](' + COLOR_WORDS.join('|') + ')(-\\d+)?$');

  /* 归属：共用 / 男 / 女。'shared' 是默认值，不写进数据，省得旧数据多一个字段 */
  const BELONGS = [
    { k: 'shared', label: '共用' },
    { k: 'male', label: '男' },
    { k: 'female', label: '女' },
  ];
  SD.belongs = () => BELONGS.map((b) => Object.assign({}, b));
  SD.belongLabel = (k) => {
    const b = BELONGS.find((x) => x.k === k);
    return b ? b.label : '共用';
  };

  function nameKey(name) {
    return String(name || '').replace(/\s+/g, '').toLowerCase();
  }
  function baseKey(name) {
    return nameKey(name).replace(COLOR_RE, '');
  }
  SD.itemKey = baseKey;
  SD.colors = () => COLOR_WORDS.slice();

  /* 精确同名检测（名字完全一致，颜色不同算两件）。opts: { skipOwnerId } / { skip } */
  SD.findDupes = function (name, opts) {
    const key = nameKey(name);
    if (!key) return [];
    const o = opts || {};
    const out = [];
    state.nodes.forEach((n) => {
      if (o.skipOwnerId && n.id === o.skipOwnerId) return;
      (n.items || []).forEach((it) => {
        if (o.skip && o.skip.ownerId === n.id && o.skip.itemId === it.id) return;
        if (nameKey(it.name) === key) out.push({ ownerId: n.id, owner: n, item: it });
      });
    });
    return out.sort((a, b) => SD.pathText(a.ownerId).localeCompare(SD.pathText(b.ownerId), 'zh'));
  };

  /* 颜色后缀：base-黑色。颜色名留在名字里，下次识图仍能靠 baseKey 认出来 */
  SD.colorSuffix = function (base, color) {
    return String(base || '').trim() + '-' + color;
  };

  /* 在某个单元里取不重名的名字：base → base-2 → base-3 */
  SD.uniqueName = function (ownerId, base) {
    const n = SD.get(ownerId);
    const used = new Set(((n && n.items) || []).map((x) => String(x.name).toLowerCase()));
    if (!used.has(base.toLowerCase())) return base;
    for (let i = 2; i < 100; i += 1) {
      const cand = base + '-' + i;
      if (!used.has(cand.toLowerCase())) return cand;
    }
    return base + '-' + String(Date.now()).slice(-4);
  };

  /* 迁移物品：把某件物品从源单元移到目标单元（同名合并），返回是否成功 */
  SD.moveItem = function (fromOwner, toOwner, itemId) {
    if (fromOwner === toOwner) return false;
    const src = SD.get(fromOwner);
    const dst = SD.get(toOwner);
    if (!src || !dst || !src.items) return false;
    const i = src.items.findIndex((x) => x.id === itemId);
    if (i < 0) return false;
    const it = src.items[i];
    dst.items = dst.items || [];
    /* 同名同色才算同一件；「冬被-黑色」搬进已有「冬被-白色」的格子里应各记一条 */
    const same = dst.items.find((x) => nameKey(x.name) === nameKey(it.name));
    if (same) {
      same.qty = (same.qty || 1) + (it.qty || 1);
      /* 目标格已有同名：把它在多张照片上的标记也并过去 */
      const srcMarks = SD.marksOf(src, it);
      if (srcMarks.length) {
        const marks = Array.isArray(same.marks) ? same.marks.slice() : [];
        if (!marks.length && same.box) marks.push({ photoId: same.photoId || '', box: same.box });
        srcMarks.forEach((m) => {
          const rec = SD.addNodePhoto(dst.id, m.photo);
          if (!rec) return;
          const pid = rec.id || '';
          if (!marks.some((x) => (x.photoId || '') === pid && x.box.join(',') === m.box.join(','))) {
            marks.push({ photoId: pid, box: m.box });
          }
        });
        if (marks.length) same.marks = marks;
      }
    }
    else {
      const copy = Object.assign({}, it, { id: uid('it'), createdAt: Date.now() });
      /* 坐标是相对它自己那张照片的：目标单元里没有同一张照片就用不了，否则会裁错位置。
         有的话把照片并进目标单元，坐标和 photoId 一起带过去 */
      const srcMarks = SD.marksOf(src, it);
      if (srcMarks.length) {
        const marks = [];
        srcMarks.forEach((m) => {
          const rec = SD.addNodePhoto(dst.id, m.photo);
          if (rec) marks.push({ photoId: rec.id || '', box: m.box });
        });
        if (marks.length) {
          copy.marks = marks;
          copy.box = marks[0].box;
          copy.photoId = marks[0].photoId || '';
        } else {
          delete copy.box;
          delete copy.photoId;
          delete copy.marks;
        }
      } else {
        delete copy.box;
        delete copy.photoId;
        delete copy.marks;
      }
      dst.items.push(copy);
    }
    src.items.splice(i, 1);
    commit();
    return true;
  };

  /* 把若干条同名旧记录并到 toOwner 下的一条记录（旧记录删除），返回新记录。
     数量取旧记录之和——这是「把已有的那件搬过来」，不是重新数一遍。
     备注/照片没传就沿用旧记录；box 只在目标单元照片就是这张照片时才由调用方传入。 */
  SD.consolidate = function (dupes, toOwner, patch) {
    const dst = SD.get(toOwner);
    if (!dst) return null;
    const p = patch || {};
    const first = (dupes || [])[0];
    const name = String(p.name || (first && first.item.name) || '').trim();
    if (!name) return null;
    let qty = 0;
    (dupes || []).forEach((d) => {
      const src = SD.get(d.ownerId);
      if (!src || !src.items) return;
      qty += d.item.qty || 1;
      src.items = src.items.filter((x) => x.id !== d.item.id);
    });
    dst.items = dst.items || [];
    const exist = dst.items.find((x) => nameKey(x.name) === nameKey(name));
    if (exist) {
      exist.qty = (exist.qty || 1) + (qty || 1);
      if (p.box && !exist.box) {
        exist.box = p.box;
        if (p.photoId) exist.photoId = p.photoId;
      }
      commit();
      return exist;
    }
    const item = {
      id: uid('it'), name, qty: qty || 1,
      note: p.note != null ? p.note : (first ? first.item.note : ''),
      photo: p.photo != null ? p.photo : (first ? first.item.photo : ''),
      createdAt: Date.now(),
    };
    const belong = p.belong != null ? p.belong : (first ? first.item.belong : '');
    if (belong && belong !== 'shared') item.belong = belong;
    const exp = p.expireAt != null ? p.expireAt : (first ? first.item.expireAt : '');
    if (exp) item.expireAt = exp;
    if (p.box) {
      item.box = p.box;
      if (p.photoId) item.photoId = p.photoId;
    }
    dst.items.push(item);
    commit();
    return item;
  };

  /* 近似同名检测（给 AI 识图用）：剥掉颜色后缀后完全相同或一个包含另一个都算，
     按精确优先排序。识别出「冬被」时，能同时匹配到「冬被」「冬被-黑色」。 */
  SD.findSimilar = function (name, opts) {
    const key = baseKey(name);
    if (!key || key.length < 2) return [];
    const o = opts || {};
    const out = [];
    state.nodes.forEach((n) => {
      if (o.skipOwnerId && n.id === o.skipOwnerId) return;
      (n.items || []).forEach((it) => {
        const k = baseKey(it.name);
        if (!k || k.length < 2) return;
        const exact = k === key;
        if (exact || k.indexOf(key) >= 0 || key.indexOf(k) >= 0) {
          out.push({ ownerId: n.id, owner: n, item: it, exact: exact });
        }
      });
    });
    return out.sort((a, b) =>
      (b.exact ? 1 : 0) - (a.exact ? 1 : 0) ||
      SD.pathText(a.ownerId).localeCompare(SD.pathText(b.ownerId), 'zh'));
  };

  /* 批量入库（AI 识图 / 预设多选）：先查近似同名，确认要迁移的搬过来，其余新记。
     返回 { added, moved } */
  SD.ingestItems = async function (ownerId, list) {
    const items = (list || [])
      .map((x) => (typeof x === 'string' ? { name: x } : x))
      .filter((x) => x && String(x.name || '').trim());
    if (!items.length) return { added: 0, moved: 0 };

    const review = items
      .map((x) => ({ name: x.name.trim(), qty: x.qty || 1, box: x.box || null, photoId: x.photoId || '',
        dupes: SD.findSimilar(x.name, { skipOwnerId: ownerId }) }))
      .filter((x) => x.dupes.length);

    let picks = [];
    if (review.length) picks = (await openMigrateReview({ ownerId: ownerId, list: review })) || [];

    const movedNames = new Set(picks.map((p) => p.name.toLowerCase()));
    const rest = items.filter((x) => !movedNames.has(String(x.name).trim().toLowerCase()));

    let added = 0;
    if (rest.length) added = SD.addItems(ownerId, rest);
    let moved = 0;
    picks.forEach((p) => {
      /* 搬过来时沿用旧记录的名字（可能带颜色后缀），别被识别出的裸名覆盖 */
      const target = p.dupes && p.dupes[0] ? p.dupes[0].item.name : p.name;
      if (SD.consolidate(p.dupes, ownerId, { name: target, box: p.box, photoId: p.photoId })) moved += 1;
    });
    return { added: added, moved: moved };
  };

  SD.stats = function () {
    const spaces = SD.spaces().length;
    const units = state.nodes.filter((n) => n.type !== 'space').length;
    const items = state.nodes.reduce((s, n) => s + (n.items ? n.items.length : 0), 0);
    return { spaces, units, items, todos: SD.todos().length };
  };

  /* 待办单元：快捷创建后尚未补全信息的草稿 */
  SD.todos = () =>
    state.nodes
      .filter((n) => n.draft)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  /* 某个空间（含子单元）的待办统计：待办数 + 其中 AI 已识别完成数 */
  SD.spaceDrafts = function (spaceId) {
    const drafts = state.nodes.filter(
      (n) => n.draft && SD.path(n.id).some((p) => p.id === spaceId)
    );
    return {
      todos: drafts.length,
      aiDone: drafts.filter((n) => n.aiState === 'done').length,
    };
  };

  /* 把 AI 识别结果写回草稿节点 */
  SD.setDraftAi = function (id, patch) {
    const n = SD.get(id);
    if (!n || !n.draft) return;
    Object.assign(n, patch);
    commit();
    document.dispatchEvent(new CustomEvent('sd:draftai', { detail: id }));
    return n;
  };

  /* 补全后转为正式单元 */
  SD.finishDraft = function (id, patch) {
    const n = SD.get(id);
    if (!n) return;
    Object.assign(n, patch);
    delete n.draft;
    delete n.aiState;
    delete n.aiItems;
    delete n.aiJobId;
    delete n.aiPhotoId;
    commit();
    return n;
  };

  /* ---------------------------------------------------------
   * 5. 搜索
   * -------------------------------------------------------*/
  function hit(text, q) {
    return String(text || '').toLowerCase().indexOf(q) >= 0;
  }

  /* ---------- 拼音索引（首字母 / 全拼）----------
     表由 shared/pinyin-data.js 提供（GB2312 6763 字），没加载就自动跳过。 */
  const PY_MAP = (function () {
    const raw = global.__SD_PY__;
    if (!raw || !raw.chars || !raw.data) return null;
    const m = new Map();
    const parts = raw.data.split(' ');
    const chars = raw.chars;
    for (let i = 0; i < chars.length; i++) m.set(chars[i], parts[i] || '');
    return m;
  })();
  const PY_CACHE = new Map();
  const PY_SKIP = /[\s·,，。、；;:：!！?？（）()\[\]【】\-_/\\'"]/;

  /* 一段文字 → { initials: 首字母串, full: [去声调连写变体] } */
  function pyForms(text) {
    const s = String(text || '');
    if (!s) return null;
    const cached = PY_CACHE.get(s);
    if (cached) return cached;
    let initials = '';
    let variants = [''];
    let any = false;
    for (const ch of s) {
      if (PY_SKIP.test(ch)) continue;
      const rd = PY_MAP && PY_MAP.get(ch);
      const lower = ch.toLowerCase();
      if (!rd) {
        initials += lower;
        variants = variants.map((v) => v + lower);
        continue;
      }
      any = true;
      const rs = rd.split(',');
      initials += rs[0][0] || '';
      const next = [];
      for (const v of variants) {
        for (const r of rs.slice(0, 2)) {
          if (next.length < 16) next.push(v + r);
        }
      }
      variants = next;
    }
    if (!any) return null;
    const out = { initials: initials, full: variants };
    if (PY_CACHE.size > 3000) PY_CACHE.clear();
    PY_CACHE.set(s, out);
    return out;
  }

  /* 拼音命中：q 全是小写字母/数字时才启用，避免干扰中文子串搜索 */
  function pyHit(text, q) {
    if (!PY_MAP || q.length < 1) return false;
    const f = pyForms(text);
    if (!f) return false;
    if (f.full.some((v) => v.indexOf(q) >= 0)) return true;
    /* 首字母只在输入 2 个以上字母时匹配，单个字母太容易误伤 */
    return q.length >= 2 && f.initials.indexOf(q) >= 0;
  }

  SD.search = function (query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const latin = /^[a-z0-9]{2,}$/.test(q);
    const matchText = (text) => {
      if (hit(text, q)) return true;
      return latin ? pyHit(text, q) : false;
    };
    const out = [];
    state.nodes.forEach((n) => {
      const nameHit = matchText(n.name);
      const noteHit = matchText(n.note);
      if (nameHit || noteHit) {
        out.push({ kind: 'node', node: n, path: SD.path(n.id), field: nameHit ? 'name' : 'note' });
      }
      (n.items || []).forEach((it) => {
        const nHit = matchText(it.name);
        if (nHit || matchText(it.note)) {
          out.push({
            kind: 'item', node: n, item: it, path: SD.path(n.id),
            field: nHit ? 'name' : 'note',
          });
        }
      });
    });
    const rank = (r) => (r.node.type === 'space' ? 0 : 1) * 10 + (r.kind === 'node' ? 0 : 1);
    return out.sort((a, b) => rank(a) - rank(b) || a.path.length - b.path.length);
  };

  /* 搜索历史：最近搜过的词，点一下就能复搜 */
  const HIST_KEY = 'sd_search_hist_v1';
  SD.searchHistory = function () {
    try {
      const a = JSON.parse(global.localStorage.getItem(HIST_KEY) || '[]');
      return Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.trim()) : [];
    } catch (e) { return []; }
  };
  SD.rememberSearch = function (q) {
    q = String(q || '').trim();
    if (!q) return;
    const list = SD.searchHistory().filter((x) => x.toLowerCase() !== q.toLowerCase());
    list.unshift(q);
    try { global.localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 8))); } catch (e) { /* 隐私模式忽略 */ }
  };
  SD.clearSearchHistory = function () {
    try { global.localStorage.removeItem(HIST_KEY); } catch (e) { /* ignore */ }
  };

  SD.highlight = function (text, query) {
    const q = String(query || '').trim();
    const safe = esc(text);
    if (!q) return safe;
    const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
    return safe.replace(re, '<mark>$1</mark>');
  };

  /* ---------------------------------------------------------
   * 6. UI 基础组件：Toast / Sheet / Confirm
   * -------------------------------------------------------*/
  const UI = (SD.ui = {});

  UI.toast = function (msg, ms) {
    let el = $('.sd-toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'sd-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('is-on'), ms || 1800);
  };

  UI.sheet = function (opts) {
    opts = opts || {};
    const back = document.createElement('div');
    back.className = 'sd-backdrop';
    /* 放大查看层（950）开着时，弹层得再抬一层，否则看不见 */
    if (document.querySelector('.an-lb')) back.classList.add('above-lb');
    back.innerHTML =
      '<div class="sd-sheet" role="dialog" aria-modal="true">' +
        '<div class="sd-grab"></div>' +
        '<div class="sd-sheet-head">' +
          '<div class="sd-sheet-t">' +
            '<h3>' + (opts.titleHTML || esc(opts.title || '')) + '</h3>' +
            (opts.sub ? '<p class="sd-sheet-sub">' + opts.sub + '</p>' : '') +
          '</div>' +
          '<button class="sd-x" aria-label="关闭">' + icon('close', 18) + '</button>' +
        '</div>' +
        '<div class="sd-sheet-body">' + (opts.body || '') + '</div>' +
        (opts.foot ? '<div class="sd-sheet-foot">' + opts.foot + '</div>' : '') +
      '</div>';
    document.body.appendChild(back);
    document.body.classList.add('sd-lock');

    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      back.classList.remove('is-on');
      /* 叠了另一层弹层时不能解锁，否则背后的弹层会跟着滚动 */
      setTimeout(() => {
        back.remove();
        if (!document.querySelector('.sd-backdrop') && !document.querySelector('.an-lb')) {
          document.body.classList.remove('sd-lock');
        }
      }, 220);
      if (opts.onClose) opts.onClose();
    }
    back.addEventListener('click', (e) => {
      if (e.target === back) close();
    });
    back.querySelector('.sd-x').addEventListener('click', close);

    requestAnimationFrame(() => back.classList.add('is-on'));
    if (opts.onMount) opts.onMount(back, close);
    return { el: back, close };
  };

  UI.confirm = function (opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      const s = UI.sheet({
        title: opts.title || '确认操作',
        body: '<p class="sd-confirm-text">' + esc(opts.message || '') + '</p>',
        foot:
          '<button class="sd-btn" data-no>取消</button>' +
          '<button class="sd-btn ' + (opts.danger ? 'sd-btn-danger' : 'sd-btn-primary') + '" data-yes>' +
          esc(opts.okText || '确定') + '</button>',
        onMount(root, close) {
          root.querySelector('[data-no]').addEventListener('click', () => { done(false); close(); });
          root.querySelector('[data-yes]').addEventListener('click', () => { done(true); close(); });
        },
        onClose() { done(false); },
      });
      return s;
    });
  };

  /* 输入弹层：替代原生 prompt（移动端 WebView 常禁用）。返回 Promise<string|null>
     opts.presets：常用值数组，渲染成 chips，点一下即填入（再点确定或直接提交） */
  UI.prompt = function (opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      const presets = Array.isArray(opts.presets) ? opts.presets : [];
      const chipsHTML = presets.length
        ? '<div class="sd-preset-chips">' +
            presets.map((p) => '<button type="button" class="sd-preset-chip" data-p="' + esc(p) + '">' + esc(p) + '</button>').join('') +
          '</div>'
        : '';
      UI.sheet({
        title: opts.title || '输入',
        body:
          chipsHTML +
          '<label class="sd-field"><span>' + esc(opts.label || '名称') + '</span>' +
            '<input class="sd-input" name="val" maxlength="20" autocomplete="off" placeholder="' +
              esc(opts.placeholder || '') + '" value="' + esc(opts.value || '') + '"></label>',
        foot:
          '<button class="sd-btn" data-no>取消</button>' +
          '<button class="sd-btn sd-btn-primary" data-yes>' + esc(opts.okText || '确定') + '</button>',
        onMount(root, close) {
          const input = root.querySelector('[name=val]');
          const submit = () => { done(input.value.trim()); close(); };
          /* 点常用项：填入输入框并高亮，自动聚焦「确定」 */
          root.querySelectorAll('[data-p]').forEach((b) =>
            b.addEventListener('click', () => {
              input.value = b.dataset.p;
              root.querySelectorAll('[data-p]').forEach((x) => x.classList.toggle('is-on', x === b));
              input.focus();
            }));
          root.querySelector('[data-no]').addEventListener('click', () => { done(null); close(); });
          root.querySelector('[data-yes]').addEventListener('click', submit);
          input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
          setTimeout(() => { if (!input.value) input.focus(); input.select(); }, 260);
        },
        onClose() { done(null); },
      });
    });
  };

  /* 表单字段：拍照 / 选图 */
  /* 照片选择：可拍/选多张。第一张是封面，缩略条里可切换封面、删掉多余照片。
     photos: dataURL 数组（第一张为封面） */
  function photoFieldHTML(photos) {
    const list = (photos || []).filter(Boolean);
    const thumbs = list.map((d, i) =>
      '<span class="sd-photo-thumb' + (i === 0 ? ' is-cover' : '') + '" data-thumb="' + i + '">' +
        '<img src="' + d + '" alt="">' +
        (i === 0 ? '<em>封面</em>' : '') +
        '<button type="button" class="sd-photo-thumb-x" data-thumb-x="' + i + '" aria-label="删除这张">' + icon('close', 11) + '</button>' +
      '</span>').join('');
    return (
      '<div class="sd-photo" data-photo>' +
        '<input type="file" accept="image/*" capture="environment" hidden multiple>' +
        '<img class="sd-photo-img" alt=""' + (list[0] ? ' src="' + list[0] + '"' : ' hidden') + '>' +
        '<div class="sd-photo-empty"' + (list[0] ? ' hidden' : '') + '>' +
          icon('camera', 26) + '<span>拍照 / 从相册选</span>' +
        '</div>' +
        '<span class="sd-photo-count" data-count' + (list.length > 1 ? '' : ' hidden') + '>' + list.length + ' 张</span>' +
        '<div class="sd-photo-strip" data-strip' + (list.length ? '' : ' hidden') + '>' + thumbs +
          '<button type="button" class="sd-photo-add" data-photo-add aria-label="再加一张">' + icon('plus', 16) + '</button>' +
        '</div>' +
      '</div>'
    );
  }

  /* 读取照片字段：{ cover, photos:[data...] } */
  function photoFieldValue(box) {
    if (!box) return { cover: '', photos: [] };
    const photos = (box._photos || []).slice();
    return { cover: photos[0] || '', photos: photos };
  }
  SD.photoFieldValue = photoFieldValue;

  function compressImage(file, max, quality) {
    max = max || 1200;
    quality = quality || 0.72;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('img'));
        img.onload = () => {
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  SD.compressImage = compressImage;

  function bindPhoto(root) {
    $$('[data-photo]', root).forEach((box) => {
      const input = box.querySelector('input[type=file]');
      const img = box.querySelector('.sd-photo-img');
      const empty = box.querySelector('.sd-photo-empty');
      const strip = box.querySelector('[data-strip]');
      const count = box.querySelector('[data-count]');
      /* 初始照片：从已渲染的缩略条读出（历史多张都带上）；没有就从封面 img 取 */
      if (!Array.isArray(box._photos)) {
        const seeded = Array.from(strip ? strip.querySelectorAll('.sd-photo-thumb img') : []).map((im) => im.getAttribute('src'));
        box._photos = seeded.length ? seeded : (img.getAttribute('src') ? [img.getAttribute('src')] : []);
      }

      function renderStrip() {
        const list = box._photos;
        if (img) {
          if (list[0]) { img.src = list[0]; img.hidden = false; }
          else { img.removeAttribute('src'); img.hidden = true; }
        }
        if (empty) empty.hidden = !!list[0];
        if (count) { count.hidden = list.length <= 1; count.textContent = list.length + ' 张'; }
        if (!strip) return;
        strip.hidden = !list.length;
        strip.innerHTML = list.map((d, i) =>
          '<span class="sd-photo-thumb' + (i === 0 ? ' is-cover' : '') + '" data-thumb="' + i + '">' +
            '<img src="' + d + '" alt="">' +
            (i === 0 ? '<em>封面</em>' : '') +
            '<button type="button" class="sd-photo-thumb-x" data-thumb-x="' + i + '" aria-label="删除这张">' + icon('close', 11) + '</button>' +
          '</span>').join('') +
          '<button type="button" class="sd-photo-add" data-photo-add aria-label="再加一张">' + icon('plus', 16) + '</button>';
        strip.querySelectorAll('[data-thumb]').forEach((b) =>
          b.addEventListener('click', (e) => {
            if (e.target.closest('[data-thumb-x]')) return;
            const i = parseInt(b.dataset.thumb, 10);
            if (i > 0) { const d = box._photos.splice(i, 1)[0]; box._photos.unshift(d); renderStrip(); emit(); }
          }));
        strip.querySelectorAll('[data-thumb-x]').forEach((b) =>
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            box._photos.splice(parseInt(b.dataset.thumbX, 10), 1);
            renderStrip(); emit();
          }));
        strip.querySelector('[data-photo-add]')?.addEventListener('click', () => input.click());
      }
      function emit() { box.dispatchEvent(new CustomEvent('sd:photochange')); }

      box._renderStrip = renderStrip;
      box._photos = box._photos.slice();
      renderStrip();

      box.addEventListener('click', (e) => {
        if (e.target.closest('[data-thumb]') || e.target.closest('[data-photo-add]')) return;
        input.click();
      });
      input.addEventListener('change', async () => {
        const files = Array.from(input.files || []);
        if (!files.length) return;
        box.classList.add('is-busy');
        for (const f of files) {
          try {
            const data = await compressImage(f);
            if (!box._photos.includes(data)) box._photos.push(data);
          } catch (e) { UI.toast('有一张照片读不出来，已跳过'); }
        }
        box.classList.remove('is-busy');
        input.value = '';
        renderStrip();
        emit();
      });
    });
  }
  SD.bindPhoto = bindPhoto;

  /* 给照片字段塞入初始多张照片（编辑时把历史照片全带上） */
  function seedPhotos(box, photos) {
    if (!box) return;
    box._photos = (photos || []).filter(Boolean).slice();
    if (box._renderStrip) box._renderStrip();
  }
  SD.seedPhotos = seedPhotos;

  /* ---------------------------------------------------------
   * 7. 表单动作（三个 Demo 共用，保证功能一致）
   * -------------------------------------------------------*/
  const actions = (SD.actions = {});

  function typeChips(current) {
    return ['layer', 'drawer', 'box', 'grid', 'bag']
      .map((t) =>
        '<button type="button" class="sd-chip' + (t === current ? ' is-on' : '') + '" data-type="' + t + '">' +
          icon(TYPE[t].icon, 16) + '<span>' + TYPE[t].label + '</span></button>'
      ).join('');
  }

  /* 常见房间预设（新建房间时快捷选择） */
  const ROOM_PRESETS = ['客厅', '卧室', '厨房', '卫生间', '阳台', '储物间', '书房', '玄关'];
  SD.ROOM_PRESETS = ROOM_PRESETS;

  /* 房间选择：横向 chips（含「未分配」和「新建房间」）。
     房间 chip 双击 → 右上角出现小 ×，点 × 删除该房间。 */
  function roomPickerHTML(currentRoomId) {
    const rooms = SD.rooms();
    const chips = rooms.map((r) =>
      '<button type="button" class="sd-room-chip' + (r.id === currentRoomId ? ' is-on' : '') + '" data-room="' + r.id + '">' +
        '<span class="sd-room-name">' + esc(r.name) + '</span>' +
        '<span class="sd-room-del" data-room-del="' + r.id + '" role="button" aria-label="删除房间">×</span>' +
      '</button>'
    ).join('');
    return (
      '<div class="sd-field"><span>所属房间 <em>双击房间可删除</em></span><div class="sd-room-chips" data-rooms>' +
        '<button type="button" class="sd-room-chip' + (currentRoomId ? '' : ' is-on') + '" data-room="">未分配</button>' +
        chips +
        '<button type="button" class="sd-room-chip is-add" data-room-new>' + icon('plus', 13) + '新建</button>' +
      '</div></div>'
    );
  }

  /* 绑定房间 chip：单击选中 + 双击显示删除 ×。
     Safari 长按会先弹系统的「拷贝 / 共享」，所以删除入口改成双击。
     选中是立即生效的（要有即时反馈），双击的第二下再把归属还原回去。 */
  function bindRoomChips(roomsBox, getPicked, setPicked) {
    const clearAllDel = () => roomsBox.querySelectorAll('.sd-room-chip.is-del').forEach((c) => c.classList.remove('is-del'));
    const markOn = (id) => roomsBox.querySelectorAll('[data-room]').forEach((c) => c.classList.toggle('is-on', c.dataset.room === id));
    let first = null; /* { chip, prevRoomId, at }：上一次点击，用来认双击 */

    const select = (chip) => {
      setPicked(chip.dataset.room);
      markOn(chip.dataset.room);
    };

    roomsBox.querySelectorAll('[data-room]').forEach((chip) => {
      if (!chip.dataset.room) return; /* 跳过「未分配」 */
      chip.addEventListener('click', (e) => {
        if (e.target.closest('[data-room-del]')) return; /* 点 × 走删除逻辑 */
        const now = Date.now();
        if (first && first.chip === chip && now - first.at < 300) {
          /* 双击：把第一下改掉的归属还原，再露出 × */
          const prev = first.prevRoomId;
          first = null;
          setPicked(prev);
          markOn(prev);
          clearAllDel();
          chip.classList.add('is-del');
          return;
        }
        if (chip.classList.contains('is-del')) {
          /* 收起 × 的这一下也记成「第一下」，紧跟着的第二下只把 × 再弹回来，不动归属 */
          first = { chip, prevRoomId: getPicked(), at: now };
          clearAllDel();
          return;
        }
        first = { chip, prevRoomId: getPicked(), at: now };
        select(chip);
      });
    });

    roomsBox.querySelectorAll('[data-room-del]').forEach((x) => {
      x.addEventListener('click', async (e) => {
        e.stopPropagation();
        const rid = x.dataset.roomDel;
        const room = SD.getRoom(rid);
        if (!room) return;
        const cnt = SD.spaces().filter((s) => s.roomId === rid).length;
        const msg = cnt
          ? '「' + room.name + '」下还有 ' + cnt + ' 个空间，删除房间后这些空间会移到「未分配」，物品不会丢失。'
          : '删除房间「' + room.name + '」？';
        const ok = await UI.confirm({ title: '删除房间', message: msg, okText: '删除', danger: true });
        if (!ok) return;
        SD.removeRoom(rid);
        if (getPicked() === rid) setPicked('');
        /* 重绘房间区 */
        const wrap = roomsBox.closest('.sd-field');
        const fresh = document.createElement('div');
        fresh.innerHTML = roomPickerHTML(getPicked());
        const newField = fresh.firstElementChild;
        wrap.replaceWith(newField);
        bindRoomChips(newField.querySelector('[data-rooms]'), getPicked, setPicked);
        UI.toast('已删除房间');
      });
    });
  }

  /* 在某个单元下新建照片子分区时的默认类型：沿用已有子分区里最多的那种；
     没有子分区时，顶层空间给「层」，其余给「抽屉」 */
  function defaultChildType(parentId) {
    const kids = SD.children(parentId);
    if (kids.length) {
      const counts = {};
      kids.forEach((k) => { counts[k.type] = (counts[k.type] || 0) + 1; });
      return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || 'layer';
    }
    const parent = SD.get(parentId);
    return parent && parent.type === 'space' ? 'layer' : 'drawer';
  }

  function defaultName(type, parentId) {
    const sib = state.nodes.filter((n) => n.parentId === (parentId || null));
    const names = sib.map((n) => n.name || '');
    const nextNum = (re) => {
      let max = 0;
      names.forEach((s) => {
        const m = s.match(re);
        if (m) max = Math.max(max, parseInt(m[1], 10) || 0);
      });
      return max + 1;
    };
    if (type === 'space') return '柜子' + nextNum(/^柜子(\d+)$/);
    if (type === 'layer') return '第' + nextNum(/^第(\d+)层$/) + '层';
    const label = TYPE[type].label;
    return label + nextNum(new RegExp('^' + label + '(\\d+)$'));
  }

  function openNodeForm(cfg) {
    const isEdit = cfg.mode === 'edit';
    const node = isEdit ? SD.get(cfg.id) : null;
    if (isEdit && !node) return;
    const type = isEdit ? node.type : (cfg.type || 'layer');
    const parentId = isEdit ? node.parentId : (cfg.parentId || null);
    const isSpace = type === 'space';

    const body =
      '<form class="sd-form" autocomplete="off">' +
        photoFieldHTML(isEdit ? SD.photos(node).map((p) => p.data) : []) +
        (isEdit && SD.photos(node).length > 1
          ? '<p class="sd-photo-note">这里一共存了 <b>' + SD.photos(node).length + '</b> 张照片，' +
            '第一张是封面；点缩略图可切换封面，点 × 删除。物品标注按各自那张显示，删照片不会删物品。</p>'
          : '') +
        (isSpace
          ? '<label class="sd-field"><span>空间名称</span>' +
              '<input class="sd-input" name="name" maxlength="20" placeholder="' + defaultName('space', parentId) + '" value="' +
              esc(isEdit ? node.name : '') + '"></label>' +
            roomPickerHTML(isEdit ? node.roomId : cfg.roomId)
          : '<div class="sd-field"><span>类型</span><div class="sd-chips">' + typeChips(type) + '</div></div>' +
            '<label class="sd-field"><span>名称</span>' +
              '<input class="sd-input" name="name" maxlength="20" placeholder="' + defaultName(type, parentId) + '" value="' +
              esc(isEdit ? node.name : '') + '"></label>') +
        '<div class="sd-item-tools">' +
          '<button type="button" class="sd-tool" data-ai hidden>' + icon('wand', 15) + '识图加物品</button>' +
        '</div>' +
        '<div class="sd-pend" data-ai-preview hidden></div>' +
        '<label class="sd-field"><span>备注 <em>放什么 / 怎么找</em></span>' +
          '<textarea class="sd-textarea" name="note" rows="3" maxlength="120" placeholder="例如：换季衣物，压缩袋装">' +
            esc(isEdit ? node.note : '') + '</textarea></label>' +
        (isEdit
          ? '<div class="sd-row-actions">' +
              (!isSpace
                ? '<button type="button" class="sd-mini" data-move="-1">' + icon('arrowUp', 15) + '上移</button>' +
                  '<button type="button" class="sd-mini" data-move="1">' + icon('arrowDown', 15) + '下移</button>'
                : '') +
              '<button type="button" class="sd-mini sd-mini-danger" data-del>' +
                icon('trash', 15) + '删除' + (isSpace ? '这个空间' : '') + '</button>' +
            '</div>'
          : '') +
      '</form>';

    const s = UI.sheet({
      title: isEdit ? (isSpace ? '编辑储物空间' : '编辑' + TYPE[node.type].label) : (isSpace ? '新建储物空间' : '添加' + TYPE[type].label),
      body,
      foot:
        '<button class="sd-btn" data-cancel>取消</button>' +
        '<button class="sd-btn sd-btn-primary" data-save>' + (isEdit ? '保存' : '添加') + '</button>',
      onMount(root, close) {
        bindPhoto(root);
        const form = root.querySelector('form');
        const nameInput = form.querySelector('[name=name]');
        let pickedType = type;

        /* 有照片时显示「识图加物品」；识别结果先缓冲，保存时才入库 */
        const photoBox = root.querySelector('[data-photo]');
        const aiPreview = root.querySelector('[data-ai-preview]');
        const aiBtn = root.querySelector('[data-ai]');
        /* 识别结果先缓冲成待入库物品，保存时随单元一起写入（取消不留脏数据） */
        let pendingItems = [];

        function paintPending() {
          if (!aiPreview) return;
          if (!pendingItems.length) { aiPreview.hidden = true; aiPreview.innerHTML = ''; return; }
          aiPreview.hidden = false;
          aiPreview.innerHTML =
            '<div class="sd-pend-head">保存时加入 <b>' + pendingItems.length + '</b> 样物品</div>' +
            '<div class="sd-pend-list">' + pendingItems.map((it, i) =>
              '<div class="sd-pend-row">' +
                '<span class="sd-pend-ph">' +
                  (it.box && it.photoData
                    ? cropImg(it.photoData, it.box)
                    : textTile(it.name)) +
                '</span>' +
                '<span class="sd-pend-nm">' + esc(it.name) + '</span>' +
                '<button type="button" class="sd-pend-x" data-x="' + i + '" aria-label="移除">' + icon('close', 13) + '</button>' +
              '</div>').join('') +
            '</div>';
          aiPreview.querySelectorAll('[data-x]').forEach((b) =>
            b.addEventListener('click', () => {
              pendingItems.splice(parseInt(b.dataset.x, 10), 1);
              paintPending();
            }));
        }

        function coverOf() { return (photoBox && photoBox._photos && photoBox._photos[0]) || ''; }
        function refreshAi() {
          if (aiBtn) aiBtn.hidden = !coverOf();
        }
        refreshAi();
        if (photoBox) photoBox.addEventListener('sd:photochange', refreshAi);
        if (aiBtn) aiBtn.addEventListener('click', () => {
          const data = coverOf();
          if (!data) { UI.toast('先拍一张照片'); return; }
          openRecognize(data, (picked) => {
            const have = new Set(pendingItems.map((x) => x.name.toLowerCase()));
            const fresh = (picked || []).filter((x) => x && x.name && !have.has(x.name.toLowerCase()));
            if (!fresh.length) { UI.toast('识别到的都在清单里了'); return; }
            fresh.forEach((x) => pendingItems.push({ name: x.name, box: x.box || null, photoData: data }));
            paintPending();
            UI.toast('加入 ' + fresh.length + ' 样，保存后入库');
          }, { okText: '加入清单' });
        });

        /* 把待入库物品的 photoData 映射成入库后那张照片的 photoId */
        function pendingForIngest(nodeId) {
          const n = SD.get(nodeId);
          const photos = n ? SD.photos(n) : [];
          return pendingItems.map((it) => {
            let photoId = '';
            if (it.box && it.photoData) {
              const rec = photos.find((p) => p.data === it.photoData);
              photoId = rec ? rec.id : '';
            }
            return { name: it.name, box: it.box || null, photoId: it.box ? photoId : '' };
          });
        }

        root.querySelectorAll('.sd-chip').forEach((chip) => {
          chip.addEventListener('click', () => {
            pickedType = chip.dataset.type;
            root.querySelectorAll('.sd-chip').forEach((c) => c.classList.toggle('is-on', c === chip));
            const ph = nameInput.getAttribute('placeholder');
            if (!nameInput.value.trim()) nameInput.setAttribute('placeholder', defaultName(pickedType, parentId));
            void ph;
          });
        });

        /* 房间选择（仅空间） */
        let pickedRoom = isEdit ? (node.roomId || '') : (cfg.roomId || '');

        function refreshRooms() {
          const oldField = root.querySelector('[data-rooms]')?.closest('.sd-field');
          if (!oldField) return;
          const fresh = document.createElement('div');
          fresh.innerHTML = roomPickerHTML(pickedRoom);
          const newField = fresh.firstElementChild;
          oldField.replaceWith(newField);
          bindRooms(newField);
        }
        function bindRooms(field) {
          const box = field.querySelector('[data-rooms]');
          bindRoomChips(box, () => pickedRoom, (v) => { pickedRoom = v; });
          box.querySelector('[data-room-new]').addEventListener('click', async () => {
            const exist = SD.rooms().map((x) => x.name);
            const name = await UI.prompt({
              title: '新建房间', label: '房间名称', placeholder: '例如：客厅、卧室', okText: '创建',
              presets: ROOM_PRESETS.filter((p) => exist.indexOf(p) < 0),
            });
            if (name == null) return;
            const r = SD.addRoom(name.trim() || '新房间');
            pickedRoom = r.id;
            refreshRooms();
          });
        }
        const roomsField = root.querySelector('[data-rooms]');
        if (roomsField) bindRooms(roomsField.closest('.sd-field'));

        root.querySelector('[data-move="-1"]')?.addEventListener('click', () => {
          SD.moveNode(node.id, -1); close();
        });
        root.querySelector('[data-move="1"]')?.addEventListener('click', () => {
          SD.moveNode(node.id, 1); close();
        });
        root.querySelector('[data-del]')?.addEventListener('click', () => {
          close();
          actions.deleteNode(node.id);
        });

        root.querySelector('[data-cancel]').addEventListener('click', close);
        root.querySelector('[data-save]').addEventListener('click', async () => {
          const name = nameInput.value.trim() || nameInput.getAttribute('placeholder');
          const pv = photoFieldValue(root.querySelector('[data-photo]'));
          const note = form.querySelector('[name=note]').value.trim();
          if (isEdit) {
            const patch = { name, photos: pv.photos, photo: pv.cover, note };
            if (!isSpace && pickedType !== node.type) patch.type = pickedType;
            if (isSpace) patch.roomId = pickedRoom || null;
            SD.updateNode(node.id, patch);
            if (!pendingItems.length) { UI.toast('已保存'); close(); return; }
            close();
            const r = await SD.ingestItems(node.id, pendingForIngest(node.id));
            UI.toast(r.moved
              ? '已保存，迁移 ' + r.moved + ' 样、新记 ' + r.added + ' 样'
              : '已保存，并加入 ' + r.added + ' 样物品');
          } else {
            const data = { parentId, type: pickedType, name, photos: pv.photos, photo: pv.cover, note };
            if (isSpace) data.roomId = pickedRoom || null;
            const created = SD.addNode(data);
            close();
            if (created && pendingItems.length) {
              const r = await SD.ingestItems(created.id, pendingForIngest(created.id));
              if (r.moved) UI.toast('已添加，迁移 ' + r.moved + ' 样、新记 ' + r.added + ' 样');
              else UI.toast(isSpace ? '空间建好了' : '已添加' + TYPE[pickedType].label);
            } else {
              UI.toast(isSpace ? '空间建好了' : '已添加' + TYPE[pickedType].label);
            }
          }
        });
        setTimeout(() => nameInput.focus({ preventScroll: true }), 260);
      },
    });
    return s;
  }

  /* 预设物品分类选择器：一级级选，选中回调 */
  function openPresetPicker(onPick) {
    const cats = Object.keys(PRESETS);
    const s = UI.sheet({
      title: '常用物品',
      body:
        '<div class="sd-preset">' +
          '<div class="sd-preset-cats">' +
            cats.map((c, i) => '<button class="sd-preset-cat' + (i === 0 ? ' on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('') +
          '</div>' +
          '<div class="sd-preset-items" data-items></div>' +
        '</div>',
      onMount(root) {
        const itemsBox = root.querySelector('[data-items]');
        function showCat(cat) {
          itemsBox.innerHTML = PRESETS[cat].map((n) =>
            '<button class="sd-preset-item" data-name="' + esc(n) + '">' + esc(n) + icon('plus', 14) + '</button>'
          ).join('');
          itemsBox.querySelectorAll('[data-name]').forEach((b) =>
            b.addEventListener('click', () => { onPick(b.dataset.name); s.close(); }));
        }
        root.querySelectorAll('[data-cat]').forEach((b) =>
          b.addEventListener('click', () => {
            root.querySelectorAll('[data-cat]').forEach((c) => c.classList.toggle('on', c === b));
            showCat(b.dataset.cat);
          }));
        showCat(cats[0]);
      },
    });
    return s;
  }

  /* ---------------------------------------------------------
   * 7.5 图片标注：圆点 + 引线数字 + 列表（识图结果 / 已存物品通用）
   * -------------------------------------------------------*/

  /* 计算标注布局：返回 {items:[{...it, cx,cy,ly,side}], ox,oy,iw,ih}
     坐标基于 stage（含 padding）的像素空间。 */
  function computeAnnotLayout(stage, img, items) {
    const sr = stage.getBoundingClientRect();
    const ir = img.getBoundingClientRect();
    const ox = ir.left - sr.left, oy = ir.top - sr.top, iw = ir.width, ih = ir.height;
    items.forEach((it) => {
      const b = it.box || [0.4, 0.4, 0.6, 0.6];
      it.cx = ox + ((b[0] + b[2]) / 2) * iw;
      it.cy = oy + ((b[1] + b[3]) / 2) * ih;
      it.side = it.cx < ox + iw / 2 ? 'L' : 'R';
    });
    const gap = 25, top = oy + 12, bot = oy + ih - 12;
    ['L', 'R'].forEach((side) => {
      const arr = items.filter((i) => i.side === side).sort((a, b) => a.cy - b.cy);
      let y = top;
      arr.forEach((it) => { y = Math.max(y, it.cy); it.ly = y; y += gap; });
      if (arr.length) {
        const over = arr[arr.length - 1].ly - bot;
        if (over > 0) arr.forEach((it) => { it.ly -= over; });
        if (arr[0].ly < top) { const d = top - arr[0].ly; arr.forEach((it) => { it.ly += d; }); }
      }
    });
    return { sr, ox, oy, iw, ih };
  }

  /* 把一组标注画到 stage（svg 画线点，labels 放数字）。
     selState（可选 Map: 名字→是否选中）让多页同名标记共用勾选状态 */
  function paintAnnot(stage, svg, labelsBox, img, items, onToggle, focusName, selState) {
    const { sr, ox, oy, iw } = computeAnnotLayout(stage, img, items);
    svg.setAttribute('viewBox', '0 0 ' + sr.width + ' ' + sr.height);
    svg.innerHTML = '';
    labelsBox.innerHTML = '';
    items.forEach((it, idx) => {
      const lx = it.side === 'L' ? ox - 22 : ox + iw + 22;
      const dx = lx - it.cx, dy = it.ly - it.cy, len = Math.hypot(dx, dy) || 1, r = 12;
      const ex = lx - (dx / len) * r, ey = it.ly - (dy / len) * r;
      const isFocus = focusName && it.name === focusName;
      const sel = selState ? (selState.get(it.name) !== false) : (it.sel !== false);
      const color = sel ? 'var(--sd-annot, #9db6d6)' : '#ff9f43';
      const stroke = sel ? '#9db6d6' : '#ff9f43';
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      ln.setAttribute('x1', it.cx); ln.setAttribute('y1', it.cy);
      ln.setAttribute('x2', ex); ln.setAttribute('y2', ey);
      ln.setAttribute('stroke', stroke); ln.setAttribute('stroke-width', isFocus ? '2.5' : '1.5');
      ln.setAttribute('stroke-linecap', 'round');
      svg.appendChild(ln);
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', it.cx); dot.setAttribute('cy', it.cy); dot.setAttribute('r', isFocus ? '6' : '4');
      dot.setAttribute('fill', stroke); dot.setAttribute('stroke', '#141210'); dot.setAttribute('stroke-width', '1.5');
      svg.appendChild(dot);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'an-lbl' + (sel ? '' : ' off') + (isFocus ? ' focus' : '');
      b.style.left = lx + 'px'; b.style.top = it.ly + 'px';
      b.textContent = idx + 1;
      b.addEventListener('click', () => onToggle(it));
      labelsBox.appendChild(b);
    });
  }

  /* 命名弹层（应用内，替代原生 prompt） */
  function askAnnotName(title, def) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      UI.sheet({
        title,
        body: '<label class="sd-field"><span>名称</span>' +
          '<input class="sd-input" data-nm maxlength="20" autocomplete="off" placeholder="例如：充电线" value="' + esc(def || '') + '"></label>',
        foot: '<button class="sd-btn" data-no>取消</button><button class="sd-btn sd-btn-primary" data-yes>确定</button>',
        onMount(root, close) {
          const input = root.querySelector('[data-nm]');
          const submit = () => { done(input.value.trim()); close(); };
          root.querySelector('[data-no]').addEventListener('click', () => { done(null); close(); });
          root.querySelector('[data-yes]').addEventListener('click', submit);
          input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
          setTimeout(() => { input.focus(); input.select(); }, 260);
        },
        onClose() { done(null); },
      });
    });
  }

  /* 应用内日历选择器：移动端比原生 date 控件好点。
     返回 Promise<'YYYY-MM-DD' | '' | null>，'' = 清除，null = 取消。 */
  SD.pickDate = function (initial, opts) {
    opts = opts || {};
    const pad = (n) => String(n).padStart(2, '0');
    const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const today = new Date();
    const todayYmd = ymd(today);
    let picked = /^\d{4}-\d{2}-\d{2}$/.test(String(initial || '')) ? String(initial) : '';
    let view = picked
      ? new Date(+picked.slice(0, 4), +picked.slice(5, 7) - 1, 1)
      : new Date(today.getFullYear(), today.getMonth(), 1);

    const quick = [
      { label: '1 周后', m: 0, d: 7 },
      { label: '1 个月后', m: 1, d: 0 },
      { label: '3 个月后', m: 3, d: 0 },
      { label: '半年后', m: 6, d: 0 },
      { label: '1 年后', m: 12, d: 0 },
    ];
    const addQuick = (q) => {
      const target = new Date(today.getFullYear(), today.getMonth() + q.m, 1);
      const dim = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
      target.setDate(Math.min(today.getDate(), dim) + q.d);
      return ymd(target);
    };

    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };

      UI.sheet({
        title: opts.title || '选择日期',
        body:
          '<div class="dp">' +
            '<div class="dp-quick">' + quick.map((q, i) =>
              '<button type="button" class="dp-chip" data-q="' + i + '">' + q.label + '</button>').join('') + '</div>' +
            '<div class="dp-head">' +
              '<button type="button" data-prev aria-label="上个月">‹</button>' +
              '<b data-ym></b>' +
              '<button type="button" data-next aria-label="下个月">›</button>' +
            '</div>' +
            '<div class="dp-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>' +
            '<div class="dp-grid" data-grid></div>' +
          '</div>',
        foot:
          '<button class="sd-btn" data-clear>清除</button>' +
          '<button class="sd-btn" data-no>取消</button>' +
          '<button class="sd-btn sd-btn-primary" data-yes>确定</button>',
        onMount(root, close) {
          const ym = root.querySelector('[data-ym]');
          const grid = root.querySelector('[data-grid]');

          function paint() {
            const y = view.getFullYear(), m = view.getMonth();
            ym.textContent = y + ' 年 ' + (m + 1) + ' 月';
            const offset = (new Date(y, m, 1).getDay() + 6) % 7;
            const total = new Date(y, m + 1, 0).getDate();
            let html = '';
            for (let i = 0; i < offset; i++) html += '<span class="dp-cell is-empty"></span>';
            for (let d = 1; d <= total; d++) {
              const key = y + '-' + pad(m + 1) + '-' + pad(d);
              html += '<button type="button" class="dp-cell' +
                (key === picked ? ' is-on' : '') +
                (key === todayYmd ? ' is-today' : '') +
                (key < todayYmd ? ' is-past' : '') +
                '" data-day="' + key + '">' + d + '</button>';
            }
            grid.innerHTML = html;
            grid.querySelectorAll('[data-day]').forEach((b) =>
              b.addEventListener('click', () => { picked = b.dataset.day; paint(); }));
          }

          root.querySelector('[data-prev]').addEventListener('click', () => {
            view = new Date(view.getFullYear(), view.getMonth() - 1, 1);
            paint();
          });
          root.querySelector('[data-next]').addEventListener('click', () => {
            view = new Date(view.getFullYear(), view.getMonth() + 1, 1);
            paint();
          });
          root.querySelectorAll('[data-q]').forEach((b) =>
            b.addEventListener('click', () => {
              done(addQuick(quick[parseInt(b.dataset.q, 10)]));
              close();
            }));
          root.querySelector('[data-clear]').addEventListener('click', () => { done(''); close(); });
          root.querySelector('[data-no]').addEventListener('click', () => { done(null); close(); });
          root.querySelector('[data-yes]').addEventListener('click', () => { done(picked); close(); });
          paint();
        },
        onClose() { done(null); },
      });
    });
  };
  /* 放大查看 + 手动补标。items 与主视图共享（直接改 box），新增项 push 进去并回调 onAdd。
     opts.onAdd(name, box) 给了就由它落库（只读标注层用），没给就只加在内存里。 */
  function openAnnotZoom(photo, items, onChange, opts) {
    opts = opts || {};
    let scale = 1, tx = 0, ty = 0, addMode = false;
    const pts = new Map();
    let drag = null, pinch = null, moved = false;

    const back = document.createElement('div');
    back.className = 'an-lb';
    back.innerHTML =
      '<div class="an-lb-top">' +
        '<div class="an-lb-head"><div class="an-lb-title">查看照片</div>' +
          '<div class="an-lb-sub" data-hint>双指缩放 / 拖动查看</div></div>' +
        '<button class="tb-btn" data-add aria-label="标记">' + icon('plus', 18) + '</button>' +
        '<button class="tb-btn" data-close aria-label="关闭">' + icon('close', 18) + '</button>' +
      '</div>' +
      '<div class="an-lb-body" data-body>' +
        '<img data-img alt="">' +
        '<div class="an-lb-marks" data-marks></div>' +
      '</div>';
    document.body.appendChild(back);
    document.body.classList.add('sd-lock');

    const body = back.querySelector('[data-body]');
    const img = back.querySelector('[data-img]');
    const marks = back.querySelector('[data-marks]');
    const addBtn = back.querySelector('[data-add]');
    const hint = back.querySelector('[data-hint]');
    img.src = photo;

    function applyTf() { img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')'; paintMarks(); }
    function fit() {
      const w = body.clientWidth, h = body.clientHeight;
      const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
      img.style.width = nw + 'px'; img.style.height = nh + 'px';
      scale = Math.min(w / nw, h / nh);
      tx = (w - nw * scale) / 2; ty = (h - nh * scale) / 2; applyTf();
    }
    function paintMarks() {
      const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
      marks.innerHTML = '';
      items.forEach((it, idx) => {
        const b = it.box; if (!b) return;
        const x = tx + ((b[0] + b[2]) / 2) * nw * scale;
        const y = ty + ((b[1] + b[3]) / 2) * nh * scale;
        const d = document.createElement('div');
        d.className = 'an-lbm' + (it.manual && !it.name ? ' is-draft' : '');
        d.style.left = x + 'px'; d.style.top = y + 'px';
        d.textContent = idx + 1;
        marks.appendChild(d);
      });
    }
    function close() {
      back.classList.remove('on');
      /* 命名框可能还开着，等它也走了再解锁 */
      if (!document.querySelector('.sd-backdrop')) document.body.classList.remove('sd-lock');
      setTimeout(() => back.remove(), 240);
      if (onChange) onChange();
    }
    back.querySelector('[data-close]').addEventListener('click', close);
    addBtn.addEventListener('click', () => {
      addMode = !addMode;
      addBtn.classList.toggle('on', addMode);
      body.classList.toggle('adding', addMode);
      hint.textContent = addMode ? '点图片任意位置，添加标记' : '双指缩放 / 拖动查看';
    });

    function mid() { const a = [...pts.values()]; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; }
    body.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { body.setPointerCapture(e.pointerId); } catch (_) {}
      if (pts.size === 1) { drag = { x: e.clientX, y: e.clientY, tx, ty }; moved = false; }
      else if (pts.size === 2) { drag = null; const m = mid(); pinch = { d: m.d, scale, tx, ty, mx: m.x, my: m.y }; }
    });
    body.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) {
        const m = mid(), f = m.d / pinch.d;
        const ns = Math.max(.2, Math.min(8, pinch.scale * f));
        const r = body.getBoundingClientRect(), px = pinch.mx - r.left, py = pinch.my - r.top;
        tx = px - (px - pinch.tx) * (ns / pinch.scale);
        ty = py - (py - pinch.ty) * (ns / pinch.scale);
        scale = ns; applyTf();
      } else if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        if (moved) { tx = drag.tx + dx; ty = drag.ty + dy; applyTf(); }
      }
    });
    function endPtr(e) {
      const wasTap = drag && !moved && pts.size === 1;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 0) { if (wasTap && addMode) addAt(e); drag = null; }
    }
    body.addEventListener('pointerup', endPtr);
    body.addEventListener('pointercancel', endPtr);
    body.addEventListener('wheel', (e) => {
      e.preventDefault();
      const f = e.deltaY < 0 ? 1.12 : 0.9;
      const r = body.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      const ns = Math.max(.2, Math.min(8, scale * f));
      tx = px - (px - tx) * (ns / scale); ty = py - (py - ty) * (ns / scale); scale = ns; applyTf();
    }, { passive: false });

    async function addAt(e) {
      const r = body.getBoundingClientRect();
      const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
      const nx = (e.clientX - r.left - tx) / (nw * scale);
      const ny = (e.clientY - r.top - ty) / (nh * scale);
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) {
        UI.toast('点在照片上才算标记');
        return;
      }
      const w = 0.09, h = 0.11, cl = (t) => Math.max(0, Math.min(1, t));
      /* 先把这个点落到图上再问名字：点了就有反馈，取消再把点收回去 */
      const draft = {
        name: '',
        box: [cl(nx - w / 2), cl(ny - h / 2), cl(nx + w / 2), cl(ny + h / 2)],
        sel: true,
        manual: true,
      };
      items.push(draft);
      paintMarks();
      if (navigator.vibrate) try { navigator.vibrate(10); } catch (_) {}
      const name = await askAnnotName('标记物品', '');
      if (name == null) {
        const i = items.indexOf(draft);
        if (i >= 0) items.splice(i, 1);
        paintMarks();
        if (onChange) onChange();
        return;
      }
      draft.name = (name || '').trim() || ('物品' + items.length);
      paintMarks();
      if (opts.onAdd) {
        /* 由调用方落库；落完按真实数据把这条替换掉，别留半截草稿 */
        const saved = opts.onAdd(draft.name, draft.box);
        if (saved === false) {
          const i = items.indexOf(draft);
          if (i >= 0) items.splice(i, 1);
          paintMarks();
          if (onChange) onChange();
          return;
        }
        paintMarks();
      }
      if (onChange) onChange();
      UI.toast('已标记「' + draft.name + '」');
    }

    /* 先强制回流再上 .on 触发过渡；不依赖 rAF（后台标签页 rAF 不触发） */
    void back.offsetWidth;
    back.classList.add('on');
    if (img.complete && img.naturalWidth) setTimeout(fit, 40);
    else img.addEventListener('load', () => setTimeout(fit, 20));
    return { close };
  }

  /* 打开标注视图。opts:
       title      标题
       photo      单张照片 dataURL（与 items 搭配）
       items      单张照片上的标注 [{ name, box?, sel? }]
       pages      多张照片：[{ photo, items:[{name,box}] }]；给了 pages 就忽略 photo/items
       okText     确认按钮文案（不传则不显示确认，用于纯查看）
       onConfirm  点击确认回调 (selectedItems)
       readonly   纯查看模式（无勾选/编辑/新增，只展示 + 可放大）
       page       初始页码（多页时）
     多页时：左右滑动 / 点箭头翻照片，下方标记列表跟着翻；
     同名物品在别的照片上还有标记时，行尾显示「另 N 处」，点一下跳过去。
  */
  function openAnnotate(opts) {
    const readonly = !!opts.readonly;
    const norm = (arr) => (arr || []).map((x) => ({
      name: x.name || '', box: x.box || null, sel: x.sel !== false, manual: !!x.manual,
    }));
    let pages = (Array.isArray(opts.pages) && opts.pages.length)
      ? opts.pages.map((p) => ({ photo: p.photo || '', photoId: p.photoId || '', items: norm(p.items) }))
      : [{ photo: opts.photo || '', photoId: opts.photoId || '', items: norm(opts.items) }];
    pages = pages.filter((p) => p.photo || p.items.length);
    if (!pages.length) pages = [{ photo: '', items: [] }];
    const multi = pages.length > 1;
    let page = Math.max(0, Math.min(pages.length - 1, opts.page || 0));

    /* 勾选状态按「物品名」记，跨照片一致 */
    const selState = new Map();
    pages.forEach((p) => p.items.forEach((it) => {
      if (!selState.has(it.name)) selState.set(it.name, it.sel !== false);
    }));
    /* 某个名字一共在几张照片上出现过（用于「另 N 处」） */
    const pageHits = (name) => {
      const out = [];
      pages.forEach((p, i) => { if (p.items.some((x) => x.name === name)) out.push(i); });
      return out;
    };

    const body =
      '<div class="an-wrap">' +
        (pages.some((p) => p.photo)
          ? '<div class="an-stage" data-stage>' +
              '<img data-img alt="">' +
              '<svg data-svg></svg>' +
              '<div class="an-labels" data-labels></div>' +
              '<button class="an-zoom" data-zoom aria-label="放大">' + icon('search', 16) + '</button>' +
              (multi
                ? '<button class="an-nav an-nav-l" data-prev aria-label="上一张">' + icon('back', 15) + '</button>' +
                  '<button class="an-nav an-nav-r" data-next aria-label="下一张">' + icon('chevron', 15) + '</button>'
                : '') +
            '</div>'
          : '') +
        (multi ? '<div class="an-pager" data-pager></div>' : '') +
        '<div class="an-list" data-list></div>' +
      '</div>';

    const s = UI.sheet({
      title: opts.title || '图中物品',
      titleHTML: opts.titleHTML || '',
      sub: opts.sub || '',
      body,
      foot: (opts.onDetail
          ? '<button class="sd-btn sd-btn-ghost" data-detail>' + icon('cabinet', 15) + '查看空间详情</button>'
          : '') +
        (readonly
          ? '<button class="sd-btn" data-cancel>关闭</button>'
          : '<button class="sd-btn" data-cancel>取消</button>' +
            '<button class="sd-btn sd-btn-primary" data-ok>' + esc(opts.okText || '添加选中') + '</button>'),
      onMount(root, close) {
        const stage = root.querySelector('[data-stage]');
        const img = root.querySelector('[data-img]');
        const svg = root.querySelector('[data-svg]');
        const labels = root.querySelector('[data-labels]');
        const list = root.querySelector('[data-list]');
        const pager = root.querySelector('[data-pager]');
        let flashIdx = -1;

        function curItems() { return pages[page].items; }
        function paintPager() {
          if (!pager) return;
          pager.innerHTML =
            '<div class="an-dots">' + pages.map((p, i) =>
              '<button class="an-dot' + (i === page ? ' on' : '') + '" data-page="' + i + '" aria-label="第' + (i + 1) + '张">' +
                '<img src="' + p.photo + '" alt="">' +
                (p.items.length ? '<span>' + p.items.length + '</span>' : '') +
              '</button>').join('') + '</div>' +
            '<div class="an-page-n">' + (page + 1) + ' / ' + pages.length + '</div>';
          pager.querySelectorAll('[data-page]').forEach((b) =>
            b.addEventListener('click', () => goPage(parseInt(b.dataset.page, 10))));
        }

        function repaint() {
          const items = curItems();
          if (stage) {
            if (img) img.src = pages[page].photo;
            paintAnnot(stage, svg, labels, img, items, (it) => {
              if (readonly) return;
              selState.set(it.name, !(selState.get(it.name) !== false));
              repaint();
            }, opts.focusName, selState);
          }
          renderList();
        }

        function renderList() {
          const items = curItems();
          list.innerHTML = '';
          if (!items.length) {
            list.innerHTML = '<div class="an-empty">这张照片上还没有标注</div>';
            return;
          }
          items.forEach((it, idx) => {
            const focused = opts.focusName && it.name === opts.focusName;
            const sel = selState.get(it.name) !== false;
            const elsewhere = pageHits(it.name).filter((i) => i !== page);
            const row = document.createElement('div');
            row.className = 'an-item' + (sel ? ' on' : '') + (focused ? ' focus' : '') + (flashIdx === idx ? ' flash' : '');
            row.innerHTML =
              '<div class="an-n">' + (idx + 1) + '</div>' +
              '<div class="an-t">' + esc(it.name || '未命名') + '</div>' +
              (elsewhere.length
                ? '<button class="an-more" data-more="' + idx + '" aria-label="在别的照片上还有">另 ' + elsewhere.length + ' 处</button>'
                : '') +
              (readonly ? '' : '<button class="an-op" data-edit aria-label="改名">' + icon('edit', 14) + '</button>') +
              (readonly ? '' : '<div class="an-chk">' + icon('check', 12) + '</div>');
            row.querySelector('[data-more]')?.addEventListener('click', (e) => {
              e.stopPropagation();
              goPage(elsewhere[0]);
            });
            if (!readonly) {
              row.querySelector('[data-edit]').addEventListener('click', async (e) => {
                e.stopPropagation();
                const v = await askAnnotName('重命名物品', it.name);
                if (v != null && v.trim()) {
                  const old = it.name;
                  it.name = v.trim();
                  if (selState.has(old)) { selState.set(it.name, selState.get(old)); selState.delete(old); }
                  repaint();
                }
              });
              row.addEventListener('click', () => {
                selState.set(it.name, !(selState.get(it.name) !== false));
                repaint();
              });
            }
            list.appendChild(row);
          });
          if (opts.focusName) {
            const fi = items.findIndex((x) => x.name === opts.focusName);
            const row = list.children[fi];
            if (row) {
              row.scrollIntoView({ block: 'nearest' });
              setTimeout(() => row.classList.add('flash'), 50);
              setTimeout(() => row.classList.remove('flash'), 1600);
            }
          }
        }

        function goPage(i) {
          const n = Math.max(0, Math.min(pages.length - 1, i));
          if (n === page) return;
          page = n;
          flashIdx = -1;
          paintPager();
          if (img) {
            img.addEventListener('load', repaint, { once: true });
            img.src = pages[page].photo;
            if (img.complete) repaint();
          } else repaint();
          if (prevBtn) prevBtn.disabled = page === 0;
          if (nextBtn) nextBtn.disabled = page === pages.length - 1;
        }

        const prevBtn = root.querySelector('[data-prev]');
        const nextBtn = root.querySelector('[data-next]');
        paintPager();
        if (stage) {
          if (prevBtn) prevBtn.disabled = page === 0;
          if (nextBtn) nextBtn.disabled = page === pages.length - 1;
          prevBtn?.addEventListener('click', () => goPage(page - 1));
          nextBtn?.addEventListener('click', () => goPage(page + 1));
          /* 左右滑动翻页 */
          let sx = 0, sy = 0, tracking = false;
          stage.addEventListener('pointerdown', (e) => {
            if (e.target.closest('.an-lbl') || e.target.closest('button')) return;
            tracking = true; sx = e.clientX; sy = e.clientY;
          });
          stage.addEventListener('pointerup', (e) => {
            if (!tracking) return;
            tracking = false;
            const dx = e.clientX - sx, dy = e.clientY - sy;
            if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.4) goPage(page + (dx < 0 ? 1 : -1));
          });
          stage.addEventListener('pointercancel', () => { tracking = false; });
        }

        root.querySelector('[data-zoom]')?.addEventListener('click', () => {
          const pid = pages[page].photoId || '';
          openAnnotZoom(pages[page].photo, curItems(), repaint, {
            /* 只读层是「给这个单元补标」：落库后重画，退出也能看到 */
            onAdd: opts.ownerId
              ? (name, box) => {
                  const saved = SD.addManualMark(opts.ownerId, { name, box, photoId: pid });
                  if (!saved) return false;
                  return true;
                }
              : null,
          });
        });
        root.querySelector('[data-cancel]').addEventListener('click', close);
        root.querySelector('[data-detail]')?.addEventListener('click', () => {
          close();
          if (opts.onDetail) opts.onDetail();
        });
        root.querySelector('[data-ok]')?.addEventListener('click', () => {
          const picked = [];
          const seen = new Set();
          pages.forEach((p) => p.items.forEach((it) => {
            if (selState.get(it.name) !== false && !seen.has(it.name)) {
              seen.add(it.name);
              picked.push({ name: it.name, box: it.box, sel: true });
            }
          }));
          close();
          if (opts.onConfirm) opts.onConfirm(picked);
        });

        if (img) {
          img.addEventListener('load', repaint);
          img.src = pages[page].photo;
          if (img.complete) repaint();
        } else {
          renderList();
        }
      },
    });
    return s;
  }
  SD.openAnnotate = openAnnotate;

  /* AI 识图：识别中显示 loading，完成后切到「标注视图」多选确认 */
  function openRecognize(photoData, onPick, opts) {
    opts = opts || {};
    const s = UI.sheet({
      title: opts.title || '识别图中物品',
      body:
        '<div class="sd-rec"><img src="' + photoData + '" alt="识别中的照片">' +
          '<div class="sd-rec-status" data-status>' + icon('wand', 16) + ' 正在识别…</div>' +
          '<div class="sd-rec-list" data-list></div>' +
        '</div>',
      foot: '<button class="sd-btn" data-cancel>取消</button>',
      onMount(root, close) {
        const status = root.querySelector('[data-status]');
        root.querySelector('[data-cancel]').addEventListener('click', close);

        fetch('/api/recognize', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
          body: JSON.stringify({ image: photoData }),
        }).then((r) => r.json()).then((data) => {
          if (!data.ok) throw new Error(data.error || '识别失败');
          const items = (data.items || [])
            .map((x) => (typeof x === 'string' ? { name: x } : x))
            .filter((x) => x && x.name);
          if (!items.length) {
            status.innerHTML = icon('spark', 16) + ' 没识别出明确物品，可以手动记';
            return;
          }
          /* 切到标注视图（带框），完成多选后回调 */
          close();
          openAnnotate({
            title: '识别图中物品',
            photo: photoData,
            items: items.map((x) => ({ name: x.name, box: x.box || null, sel: true })),
            okText: opts.okText || '添加选中',
            onConfirm: (picked) => {
              if (onPick) onPick(picked);
              if (opts.onDone) opts.onDone();
            },
          });
        }).catch((e) => {
          status.innerHTML = icon('spark', 16) + ' 识别不可用：' + esc(e.message || '未知错误') + '<br>可用「常用物品」或手动输入';
        });
      },
    });
    return s;
  }

  function openItemForm(cfg) {
    const isEdit = cfg.mode === 'edit';
    const owner = SD.get(cfg.ownerId);
    if (!owner) return;
    const item = isEdit ? (owner.items || []).find((x) => x.id === cfg.itemId) : null;

    const body =
      '<form class="sd-form" autocomplete="off">' +
        photoFieldHTML(isEdit ? SD.itemPhotos(item).map((p) => p.data) : []) +
        '<div class="sd-item-tools">' +
          '<button type="button" class="sd-tool" data-preset>' + icon('list', 15) + '常用物品</button>' +
          '<button type="button" class="sd-tool" data-ai hidden>' + icon('wand', 15) + '识图添加</button>' +
        '</div>' +
        '<div class="sd-field sd-name-field">' +
          '<span>东西是什么</span>' +
          '<input class="sd-input" name="name" maxlength="30" autocomplete="off" placeholder="例如：充电线、冬被" value="' +
          esc(isEdit ? item.name : '') + '">' +
          '<div class="sd-suggest" data-suggest hidden></div>' +
        '</div>' +
        '<label class="sd-field sd-field-qty"><span>数量</span>' +
          '<input class="sd-input" name="qty" type="number" min="1" max="999" inputmode="numeric" value="' +
          (isEdit ? item.qty : 1) + '"></label>' +
        '<div class="sd-field"><span>到期日 <em>可选，药品 / 食品用</em></span>' +
          '<button type="button" class="sd-date" data-expire>' +
            '<span data-expire-t>' + (isEdit && item.expireAt ? SD.ymdText(item.expireAt) : '未设置') + '</span>' +
            icon('clock', 16) +
          '</button></div>' +
        '<div class="sd-field"><span>归属</span>' +
          '<div class="sd-chips sd-belong">' +
            SD.belongs().map((b) =>
              '<button type="button" class="sd-chip' +
                ((isEdit ? item.belong || 'shared' : 'shared') === b.k ? ' is-on' : '') +
                '" data-belong="' + b.k + '">' + b.label + '</button>').join('') +
          '</div></div>' +
        '<label class="sd-field"><span>备注</span>' +
          '<textarea class="sd-textarea" name="note" rows="2" maxlength="120" placeholder="例如：黑色、有点旧">' +
            esc(isEdit ? item.note : '') + '</textarea></label>' +
        '<p class="sd-locate">' + icon('pin', 14) + '<span>位置：' + esc(SD.pathText(owner.id)) + '</span></p>' +
        (isEdit
          ? '<div class="sd-item-actions">' +
              '<button type="button" class="sd-btn sd-btn-ghost" data-move-item>' + icon('move', 15) + '移到别处</button>' +
              '<button type="button" class="sd-btn sd-btn-ghost-danger" data-del-item>' + icon('trash', 15) + '删除这件</button>' +
            '</div>'
          : '') +
      '</form>';

    UI.sheet({
      title: isEdit ? '编辑物品' : '记一件东西',
      body,
      foot:
        '<button class="sd-btn" data-cancel>取消</button>' +
        '<button class="sd-btn sd-btn-primary" data-save>' + (isEdit ? '保存' : '记下') + '</button>',
      onMount(root, close) {
        bindPhoto(root);
        const form = root.querySelector('form');
        const nameInput = form.querySelector('[name=name]');
        const photoBox = root.querySelector('[data-photo]');
        const aiBtn = root.querySelector('[data-ai]');
        const suggest = root.querySelector('[data-suggest]');

        /* 到期日：应用内日历，避免原生 date 控件在移动端难用 */
        let expireAt = isEdit ? (item.expireAt || '') : '';
        const expireBtn = root.querySelector('[data-expire]');
        const expireText = root.querySelector('[data-expire-t]');
        function paintExpire() {
          expireText.textContent = expireAt ? SD.ymdText(expireAt) : '未设置';
          expireBtn.classList.toggle('has', !!expireAt);
        }
        expireBtn.addEventListener('click', async () => {
          const v = await SD.pickDate(expireAt, { title: '选择到期日' });
          if (v == null) return;
          expireAt = v;
          paintExpire();
        });
        paintExpire();

        /* 有照片时显示 AI 识图按钮（用封面那张） */
        const coverOf = () => (photoBox && photoBox._photos && photoBox._photos[0]) || '';
        function refreshAi() {
          if (!aiBtn) return;
          aiBtn.hidden = !(coverOf() && !isEdit);
        }
        refreshAi();
        if (photoBox) photoBox.addEventListener('sd:photochange', refreshAi);

        root.querySelector('[data-preset]').addEventListener('click', () =>
          openPresetPicker((name) => { nameInput.value = name; hideSuggest(); }));

        if (aiBtn) aiBtn.addEventListener('click', () => {
          const data = coverOf();
          if (!data) { UI.toast('先拍一张照片'); return; }
          openRecognize(data, (picked) => {
            /* 这张照片也要留在单元里，坐标才有着落；已有封面就存成第 N 张 */
            const shot = SD.addNodePhoto(owner.id, data);
            const photoId = (shot && shot.id) || '';
            const list = (picked || []).map((x) => ({
              name: typeof x === 'string' ? x : x.name,
              box: (typeof x === 'object' && x.box) || null,
              photoId: (typeof x === 'object' && x.box) ? photoId : '',
            }));
            SD.ingestItems(owner.id, list).then((r) => {
              UI.toast(r.moved
                ? '迁移了 ' + r.moved + ' 样，新记 ' + r.added + ' 样'
                : '添加了 ' + r.added + ' 样');
            });
          }, { onDone: close });
        });

        /* 输入联想 */
        function hideSuggest() { suggest.hidden = true; }
        function showSuggest() {
          const list = SD.suggest(nameInput.value, 6);
          if (!list.length) { hideSuggest(); return; }
          suggest.innerHTML = list.map((p) =>
            '<button type="button" data-s="' + esc(p.name) + '"><span>' + esc(p.name) + '</span><em>' + esc(p.cat) + '</em></button>'
          ).join('');
          suggest.hidden = false;
          suggest.querySelectorAll('[data-s]').forEach((b) =>
            b.addEventListener('click', () => { nameInput.value = b.dataset.s; hideSuggest(); }));
        }
        nameInput.addEventListener('input', showSuggest);
        nameInput.addEventListener('focus', () => { if (nameInput.value) showSuggest(); });
        nameInput.addEventListener('blur', () => setTimeout(hideSuggest, 180));

        root.querySelector('[data-cancel]').addEventListener('click', close);
        /* 归属单选：三个预设里选一个 */
        const belongChips = root.querySelectorAll('[data-belong]');
        belongChips.forEach((b) =>
          b.addEventListener('click', () => {
            belongChips.forEach((x) => x.classList.toggle('is-on', x === b));
          }));
        const pickBelong = () => {
          const on = root.querySelector('[data-belong].is-on');
          return on ? on.dataset.belong : 'shared';
        };
        root.querySelector('[data-save]').addEventListener('click', async () => {
          const name = nameInput.value.trim();
          if (!name) { UI.toast('写一下是什么东西'); nameInput.focus(); return; }
          const belong = pickBelong();
          const pv = photoFieldValue(photoBox);
          const data = {
            name,
            qty: Math.max(1, parseInt(form.querySelector('[name=qty]').value, 10) || 1),
            note: form.querySelector('[name=note]').value.trim(),
            photo: pv.cover,
            photos: pv.photos,
          };
          if (expireAt) data.expireAt = expireAt;
          if (belong !== 'shared') data.belong = belong;
          if (isEdit) {
            SD.updateItem(owner.id, item.id, Object.assign({ belong: '', expireAt: expireAt }, data));
            UI.toast('已保存');
            close();
            return;
          }
          /* 同一格里已有同名：直接合并数量，不新增一条 */
          /* 同一格里已有完全同名（颜色不同算两件）：直接合并数量 */
          const key = nameKey(name);
          const local = (owner.items || []).find((x) => nameKey(x.name) === key);
          if (local) {
            SD.updateItem(owner.id, local.id, { qty: (local.qty || 1) + data.qty });
            UI.toast('已合并到「' + local.name + '」');
            close();
            return;
          }

          /* 别处有同名：先确认是迁移还是加颜色后缀 */
          const dupes = SD.findDupes(name, { skipOwnerId: owner.id });
          if (dupes.length) {
            const r = await openDupResolver({
              name, qty: data.qty, note: data.note, photo: data.photo, belong: data.belong,
              expireAt: data.expireAt, ownerId: owner.id, dupes,
            });
            if (r.action === 'cancel') return;
            close();
            UI.toast(r.action === 'moved' ? '已迁移到此位置'
              : '已记为「' + (r.item ? r.item.name : name) + '」');
            return;
          }
          SD.addItem(owner.id, data);
          UI.toast('记好了');
          close();
        });

        if (isEdit) {
          root.querySelector('[data-del-item]').addEventListener('click', async () => {
            close();
            const ok = await UI.confirm({
              title: '删除物品', message: '「' + item.name + '」的记录会被删除。', okText: '删除', danger: true,
            });
            if (ok) { SD.removeItem(owner.id, item.id); UI.toast('已删除'); }
          });
          root.querySelector('[data-move-item]').addEventListener('click', () => {
            close();
            openMovePicker(owner.id, item.id);
          });
        }
        setTimeout(() => nameInput.focus({ preventScroll: true }), 260);
      },
    });
  }

  /* 同名物品确认：列出别处的同名记录，让用户选「迁移过来」还是「加后缀区分」。
     cfg: { name, qty, ownerId, dupes:[{ownerId,owner,item}], onDone(item, action) }
     返回 Promise<{ action:'moved'|'suffixed'|'cancel', item }> */
  function openDupResolver(cfg) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      const where = SD.pathText(cfg.ownerId);
      const list = cfg.dupes.map((d) =>
        '<li class="sd-dup-row">' +
          '<span class="sd-dup-path">' + esc(SD.pathText(d.ownerId)) + '</span>' +
          '<span class="sd-dup-qty">' + (d.item.qty || 1) + ' 件</span>' +
        '</li>').join('');

      const s = UI.sheet({
        title: '物品重名',
        body:
          '<p class="sd-confirm-text">已经有「<b>' + esc(cfg.name) + '</b>」了，在这里记之前先确认一下：</p>' +
          '<div class="sd-dup-box">' +
            '<div class="sd-dup-head">旧位置</div>' +
            '<ul class="sd-dup-list">' + list + '</ul>' +
            '<div class="sd-dup-head">这次记到</div>' +
            '<div class="sd-dup-now">' + esc(where) + '</div>' +
          '</div>' +
          '<div class="sd-dup-colors" data-colors hidden>' +
            '<div class="sd-dup-colors-h">选一个颜色区分：</div>' +
            '<div class="sd-dup-swatches">' +
              SD.colors().map((c) =>
                '<button type="button" class="sd-swatch" data-color="' + esc(c) + '">' +
                  '<i class="sd-swatch-dot" data-c="' + esc(c) + '"></i>' + esc(c) +
                '</button>').join('') +
            '</div>' +
          '</div>' +
          '<p class="sd-dup-hint">迁移会把旧位置的这一件挪到当前位置，旧记录删除；加颜色后缀会保留两条，名字变成「' + esc(cfg.name) + '-黑色」这样，以后拍照还能认出是同一种东西。</p>',
        foot:
          '<button class="sd-btn" data-cancel>取消</button>' +
          '<button class="sd-btn" data-colors-open>加颜色后缀</button>' +
          '<button class="sd-btn sd-btn-primary" data-move>迁移到此位置</button>',
        onMount(root, close) {
          const colorBox = root.querySelector('[data-colors]');
          const openBtn = root.querySelector('[data-colors-open]');
          root.querySelector('[data-cancel]').addEventListener('click', () => { done({ action: 'cancel' }); close(); });

          function pickColor(color) {
            const name = SD.uniqueName(cfg.ownerId, SD.colorSuffix(cfg.name, color));
            const item = SD.addItem(cfg.ownerId, {
              name, qty: cfg.qty, note: cfg.note, photo: cfg.photo, box: cfg.box, belong: cfg.belong,
              expireAt: cfg.expireAt,
            });
            done({ action: 'suffixed', item, color: color });
            close();
          }

          openBtn.addEventListener('click', () => {
            colorBox.hidden = false;
            openBtn.hidden = true;
            colorBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          });
          colorBox.querySelectorAll('[data-color]').forEach((b) =>
            b.addEventListener('click', () => pickColor(b.dataset.color)));

          root.querySelector('[data-move]').addEventListener('click', () => {
            const item = SD.consolidate(cfg.dupes, cfg.ownerId, {
              name: cfg.name, qty: cfg.qty, note: cfg.note, photo: cfg.photo, box: cfg.box,
              belong: cfg.belong, expireAt: cfg.expireAt,
            });
            done({ action: 'moved', item });
            close();
          });
        },
        onClose() { done({ action: 'cancel' }); },
      });
      return s;
    });
  }
  SD.openDupResolver = openDupResolver;

  /* AI 批量入库前的疑似迁移确认：识别结果里和别处同名/近似的，让用户确认搬哪一条过来。
     cfg: { ownerId, list:[{name, qty?, box?, dupes:[{ownerId,owner,item,exact}]}] } */
  function openMigrateReview(cfg) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      const rows = cfg.list
        .filter((x) => (x.dupes || []).length)
        .map((x, i) => ({ idx: i, name: x.name, qty: x.qty || 1, box: x.box || null,
          dupes: x.dupes, pick: 0, move: true }));

      const body =
        '<p class="sd-confirm-text">这张照片里有 <b>' + rows.length + '</b> 样东西在别处已经有记录了。' +
        '勾上的会从旧位置搬过来，旧记录删除；不勾的就在这儿新记一条。</p>' +
        '<div class="sd-mig-list">' +
        rows.map((r) => {
          const opts = r.dupes.map((d, j) =>
            '<button type="button" class="sd-mig-opt' + (j === 0 ? ' is-on' : '') + '" data-opt="' + j + '">' +
              '<span class="sd-mig-opt-name">' + esc(d.item.name) + '</span>' +
              '<span class="sd-mig-opt-path">' + esc(SD.pathText(d.ownerId)) + '</span>' +
              '<span class="sd-mig-opt-qty">' + (d.item.qty || 1) + ' 件</span>' +
            '</button>').join('');
          return '<div class="sd-mig-row" data-row="' + r.idx + '">' +
            '<label class="sd-mig-head">' +
              '<input type="checkbox" checked>' +
              '<span class="sd-mig-tx"><b>' + esc(r.name) + '</b>' +
                '<small>' + (r.dupes.length > 1 ? '别处有 ' + r.dupes.length + ' 条相近记录，选一条搬过来' : '从旧位置搬过来') + '</small>' +
              '</span>' +
            '</label>' +
            '<div class="sd-mig-opts">' + opts + '</div>' +
          '</div>';
        }).join('') +
        '</div>';

      const s = UI.sheet({
        title: '疑似已有记录',
        body,
        foot:
          '<button class="sd-btn" data-cancel>都新记</button>' +
          '<button class="sd-btn sd-btn-primary" data-ok>确认迁移</button>',
        onMount(root, close) {
          root.querySelectorAll('[data-row]').forEach((rowEl) => {
            const r = rows.find((x) => String(x.idx) === rowEl.dataset.row);
            rowEl.querySelectorAll('[data-opt]').forEach((b) =>
              b.addEventListener('click', () => {
                r.pick = parseInt(b.dataset.opt, 10) || 0;
                rowEl.querySelectorAll('[data-opt]').forEach((x) => x.classList.toggle('is-on', x === b));
              }));
            const cb = rowEl.querySelector('input[type=checkbox]');
            cb.addEventListener('change', () => {
              r.move = cb.checked;
              rowEl.classList.toggle('is-off', !cb.checked);
            });
          });
          root.querySelector('[data-cancel]').addEventListener('click', () => { done(null); close(); });
          root.querySelector('[data-ok]').addEventListener('click', () => {
            done(rows.filter((r) => r.move).map((r) => ({
              name: r.name, box: r.box, dupes: [r.dupes[r.pick]],
            })));
            close();
          });
        },
        onClose() { done(null); },
      });
      return s;
    });
  }
  SD.openMigrateReview = openMigrateReview;

  /* 迁移 picker：列出所有其它单元，选一个把物品移过去 */
  function openMovePicker(fromOwner, itemId) {
    const it = (SD.get(fromOwner).items || []).find((x) => x.id === itemId);
    if (!it) return;
    const targets = SD.all().filter((n) => n.id !== fromOwner);
    const s = UI.sheet({
      title: '把「' + it.name + '」移到',
      body: '<div class="sd-move-list">' +
        (targets.length
          ? targets.map((n) =>
              '<button class="sd-move-item" data-to="' + n.id + '">' +
                icon(TYPE[n.type].icon, 17) +
                '<span><b>' + esc(n.name) + '</b><small>' + esc(SD.pathText(n.id)) + '</small></span>' +
                icon('chevron', 15) +
              '</button>').join('')
          : '<p class="sd-confirm-text">还没有其它储物单元，先去建一个吧。</p>') +
        '</div>',
      onMount(root) {
        root.querySelectorAll('[data-to]').forEach((b) =>
          b.addEventListener('click', () => {
            const to = b.dataset.to;
            const ok = SD.moveItem(fromOwner, to, itemId);
            s.close();
            UI.toast(ok ? '已移到「' + SD.get(to).name + '」' : '移动失败');
          }));
      },
    });
    return s;
  }

  actions.newSpace = () => openNodeForm({ mode: 'create', type: 'space' });
  actions.newSpaceInRoom = (roomId) => openNodeForm({ mode: 'create', type: 'space', roomId });
  actions.addUnit = (parentId, type) => openNodeForm({ mode: 'create', type: type || 'layer', parentId });
  actions.editNode = (id) => openNodeForm({ mode: 'edit', id });
  actions.addItem = (ownerId) => openItemForm({ mode: 'create', ownerId });
  actions.editItem = (ownerId, itemId) => openItemForm({ mode: 'edit', ownerId, itemId });

  /* 房间管理：新建 / 改名 / 删除 / 上下移 */
  actions.manageRooms = function (onChange) {
    const notify = () => { if (onChange) onChange(); };

    function rowsHTML() {
      const rooms = SD.rooms();
      if (!rooms.length) {
        return '<p class="sd-confirm-text" style="padding:0">还没有房间。建几个房间，就能把储物空间分到客厅、卧室等。</p>';
      }
      return '<div class="rm-list">' + rooms.map((r, i) => {
        const count = SD.spaces().filter((s) => s.roomId === r.id).length;
        return '<div class="rm-row" data-row="' + r.id + '">' +
          '<span class="rm-name">' + esc(r.name) + '<em>' + count + ' 个空间</em></span>' +
          '<span class="rm-ops">' +
            '<button class="rm-op" data-up="' + r.id + '"' + (i === 0 ? ' disabled' : '') + '>' + icon('arrowUp', 15) + '</button>' +
            '<button class="rm-op" data-down="' + r.id + '"' + (i === rooms.length - 1 ? ' disabled' : '') + '>' + icon('arrowDown', 15) + '</button>' +
            '<button class="rm-op" data-rename="' + r.id + '">' + icon('edit', 14) + '</button>' +
            '<button class="rm-op danger" data-del="' + r.id + '">' + icon('trash', 14) + '</button>' +
          '</span>' +
        '</div>';
      }).join('') + '</div>';
    }

    const s = UI.sheet({
      title: '房间管理',
      body: '<div data-body>' + rowsHTML() + '</div>',
      foot: '<button class="sd-btn sd-btn-primary" data-add-room>' + icon('plus', 16) + '新建房间</button>',
      onMount(root) {
        const bodyBox = root.querySelector('[data-body]');
        const repaint = () => { bodyBox.innerHTML = rowsHTML(); bind(); notify(); };

        function bind() {
          bodyBox.querySelectorAll('[data-rename]').forEach((b) =>
            b.addEventListener('click', async () => {
              const r = SD.getRoom(b.dataset.rename);
              if (!r) return;
              const name = await UI.prompt({ title: '重命名房间', label: '房间名称', value: r.name, okText: '保存' });
              if (name == null) return;
              SD.updateRoom(r.id, { name: name.trim() || r.name });
              repaint();
            }));
          bodyBox.querySelectorAll('[data-del]').forEach((b) =>
            b.addEventListener('click', async () => {
              const r = SD.getRoom(b.dataset.del);
              if (!r) return;
              const cnt = SD.spaces().filter((s) => s.roomId === r.id).length;
              const ok = await UI.confirm({
                title: '删除房间',
                message: cnt ? '「' + r.name + '」下的 ' + cnt + ' 个空间会变成「未分配」，不会被删除。' : '删除「' + r.name + '」？',
                okText: '删除', danger: true,
              });
              if (ok) { SD.removeRoom(r.id); repaint(); }
            }));
          bodyBox.querySelectorAll('[data-up]').forEach((b) =>
            b.addEventListener('click', () => { moveRoom(b.dataset.up, -1); repaint(); }));
          bodyBox.querySelectorAll('[data-down]').forEach((b) =>
            b.addEventListener('click', () => { moveRoom(b.dataset.down, 1); repaint(); }));
        }

        function moveRoom(id, dir) {
          const rooms = SD.rooms();
          const i = rooms.findIndex((r) => r.id === id);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= rooms.length) return;
          rooms.forEach((r, k) => { r.order = k; });
          const tmp = rooms[i].order; rooms[i].order = rooms[j].order; rooms[j].order = tmp;
          state.rooms = rooms;
          commit();
        }

        root.querySelector('[data-add-room]').addEventListener('click', async () => {
          const exist = SD.rooms().map((x) => x.name);
          const name = await UI.prompt({
            title: '新建房间', label: '房间名称', placeholder: '例如：客厅、卧室', okText: '创建',
            presets: ROOM_PRESETS.filter((p) => exist.indexOf(p) < 0),
          });
          if (name == null) return;
          SD.addRoom(name.trim() || '新房间');
          repaint();
        });
        bind();
      },
    });
    return s;
  };

  /* 拍照识图：一步到位——唤起相机 → 压缩 → AI 识别 → 勾选批量入库。
     独立入口，不依赖「记物品」表单，拍照后直接给出候选。 */
  actions.smartAdd = function (ownerId) {
    if (!SD.get(ownerId)) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      input.remove();
      if (!f) return;
      UI.toast('正在识别照片…');
      let data;
      try {
        data = await compressImage(f);
      } catch (e) {
        UI.toast('这张照片读不出来，换一张试试');
        return;
      }
      /* 这张照片一定要存下来：单元还没有封面就成为封面，已有封面就作为它的第 N 张。
         物品坐标只对这张照片有效，所以入库时带上 photoId */
      const shot = SD.addNodePhoto(ownerId, data);
      const photoId = (shot && shot.id) || '';
      openRecognize(data, (picked) => {
        const list = (picked || []).map((x) => ({
          name: typeof x === 'string' ? x : x.name,
          box: (typeof x === 'object' && x.box) || null,
          photoId: (typeof x === 'object' && x.box) ? photoId : '',
        }));
        SD.ingestItems(ownerId, list).then((r) => {
          const msg = r.moved
            ? '迁移了 ' + r.moved + ' 样，新记 ' + r.added + ' 样'
            : '添加了 ' + r.added + ' 样';
          UI.toast(msg + '，照片也存好了');
        });
      });
    });
    input.click();
  };

  actions.deleteNode = async function (id) {
    const n = SD.get(id);
    if (!n) return;
    const st = SD.subtreeStats(id);
    const hasChildren = st.childUnits > 0 || st.items > 0;
    const label = TYPE[n.type].label;
    let message;
    if (hasChildren) {
      const parts = [];
      if (st.childUnits) parts.push(st.childUnits + ' 个子单元');
      if (st.items) parts.push(st.items + ' 件物品');
      message = '「' + n.name + '」里还有 ' + parts.join('、') + '，删除后这些内容也会一起删掉，无法恢复。\n确定要删除吗？';
    } else {
      message = '确定删除「' + n.name + '」吗？删掉就找不回来了。';
    }
    const ok = await UI.confirm({
      title: '删除' + label,
      message: message,
      okText: hasChildren ? '确认删除（含子内容）' : '删除',
      danger: true,
    });
    if (!ok) return;
    const back = n.parentId;
    SD.removeNode(id);
    UI.toast('已删除');
    if (back && SD.get(back)) location.hash = '#/space/' + back;
    else location.hash = '#/';
  };

  /* ---------------------------------------------------------
   * 8. 快捷创建 + 后台识别（待办单元）
   * -------------------------------------------------------*/

  /* 选择放置位置：搜索 + 层级树（文件管理器式）+ 新建顶层空间 */
  function openPlacePicker(onPick) {
    /* 构造树：根节点的孩子是顶层空间 */
    const byParent = {};
    SD.all().forEach((n) => {
      const p = n.parentId || '__root__';
      (byParent[p] = byParent[p] || []).push(n);
    });
    Object.keys(byParent).forEach((p) => byParent[p].sort((a, b) => a.order - b.order));

    /* 选已有单元 = 把照片作为它的子分区新建 */
    const defaultType = (parentId) => (parentId ? 'layer' : 'space');

    /* 递归渲染一层节点 */
    function nodeRow(n, depth) {
      const kids = byParent[n.id] || [];
      const hasKids = kids.length > 0;
      return (
        '<div class="pt-node" data-depth="' + depth + '">' +
          '<button class="pt-arrow' + (hasKids ? '' : ' is-empty') + '" data-toggle="' + n.id + '" aria-label="展开">' +
            (hasKids ? icon('chevron', 13) : '') +
          '</button>' +
          '<button class="pt-label" data-pick="' + n.id + '">' +
            '<span class="pt-ico">' + icon(TYPE[n.type].icon, 16) + '</span>' +
            '<span class="pt-name">' + esc(n.name) + '</span>' +
            '<span class="pt-kind">' + TYPE[n.type].label + '</span>' +
          '</button>' +
        '</div>' +
        '<div class="pt-kids" data-kids="' + n.id + '"' + (hasKids ? ' hidden' : '') + '>' +
          kids.map((k) => nodeRow(k, depth + 1)).join('') +
        '</div>'
      );
    }

    const roots = byParent['__root__'] || [];
    const treeHTML = roots.length
      ? roots.map((n) => nodeRow(n, 0)).join('')
      : '<div class="pt-empty">还没有储物空间，点下面「新建储物空间」开始</div>';

    const s = UI.sheet({
      title: '这张照片放到哪？',
      body:
        '<div class="pt">' +
          '<label class="pt-search">' + icon('search', 16) +
            '<input type="text" placeholder="搜索空间 / 分区名" autocomplete="off" data-q>' +
          '</label>' +
          '<p class="pt-hint">点一个位置，照片会作为它的子分区存进去</p>' +
          '<div class="pt-scroll">' +
            '<div class="pt-tree" data-tree>' + treeHTML + '</div>' +
            '<div class="pt-results" data-results hidden></div>' +
          '</div>' +
        '</div>',
      foot:
        '<button class="sd-btn" data-newroot>' + icon('plus', 16) + '新建储物空间</button>',
      onMount(root, close) {
        const treeBox = root.querySelector('[data-tree]');
        const resultsBox = root.querySelector('[data-results]');
        const qInput = root.querySelector('[data-q]');

        function bindTree(box) {
          box.querySelectorAll('[data-toggle]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              const id = btn.dataset.toggle;
              const kids = box.querySelector('[data-kids="' + id + '"]');
              if (!kids) return;
              const willOpen = kids.hidden;
              kids.hidden = !willOpen;
              btn.classList.toggle('is-open', willOpen);
            });
          });
          box.querySelectorAll('[data-pick]').forEach((b) => {
            b.addEventListener('click', () => {
              const id = b.dataset.pick;
              close();
              onPick({ parentId: id, type: defaultType(id) });
            });
          });
        }
        bindTree(treeBox);

        /* 搜索：匹配名称/路径，平铺展示结果 */
        function renderResults(q) {
          const query = q.trim().toLowerCase();
          if (!query) {
            resultsBox.hidden = true;
            treeBox.hidden = false;
            return;
          }
          const hits = SD.all().filter((n) =>
            (n.name || '').toLowerCase().indexOf(query) >= 0 ||
            SD.pathText(n.id).toLowerCase().indexOf(query) >= 0
          );
          treeBox.hidden = true;
          resultsBox.hidden = false;
          resultsBox.innerHTML = hits.length
            ? hits.map((n) =>
                '<button class="pt-hit" data-pick="' + n.id + '">' +
                  '<span class="pt-ico">' + icon(TYPE[n.type].icon, 16) + '</span>' +
                  '<span class="pt-hit-txt"><b>' + esc(n.name) + '</b>' +
                    '<small>' + esc(SD.pathText(n.id)) + '</small></span>' +
                  icon('chevron', 15) +
                '</button>').join('')
            : '<div class="pt-empty">没有匹配的储物单元</div>';
          bindTree(resultsBox);
        }
        qInput.addEventListener('input', () => renderResults(qInput.value));

        root.querySelector('[data-newroot]').addEventListener('click', () => {
          close();
          onPick({ parentId: null, type: 'space' });
        });
      },
    });
    return s;
  }

  /* 选完位置后：让用户决定现在填还是稍后补。
     place 传了就显示「这张会放进哪里」，让用户拍之前就知道落点。 */
  function openProcessPicker(onPick, place) {
    let targetHTML = '';
    let deferHint = '先存下照片，AI 在后台识别，之后再补全';
    if (place) {
      if (place.parentId && SD.get(place.parentId)) {
        const where = SD.pathText(place.parentId);
        targetHTML =
          '<div class="sd-target">' +
            icon('pin', 15) +
            '<span>本待办将放入 <b>' + esc(where) + '</b></span>' +
          '</div>';
        deferHint = '先存下照片，AI 后台识别；这条待办记在「' + where + '」里';
      } else {
        targetHTML =
          '<div class="sd-target is-new">' +
            icon('cabinet', 15) +
            '<span>会新建一个<b>独立储物空间</b></span>' +
          '</div>';
        deferHint = '先存下照片，AI 后台识别；会新建一个独立空间存放';
      }
    }
    const s = UI.sheet({
      title: '这张照片怎么处理？',
      body:
        targetHTML +
        '<div class="sd-choice">' +
          '<button class="sd-choice-item is-primary" data-now>' + icon('edit', 20) +
            '<span class="t"><b>现在填写</b><small>马上补名字和物品，AI 识别结果会实时填进来</small></span>' +
            icon('chevron', 16) +
          '</button>' +
          '<button class="sd-choice-item" data-defer>' + icon('spark', 20) +
            '<span class="t"><b>先放待办</b><small>' + esc(deferHint) + '</small></span>' +
            icon('chevron', 16) +
          '</button>' +
        '</div>',
      onMount(root) {
        root.querySelector('[data-now]').addEventListener('click', () => { s.close(); onPick('now'); });
        root.querySelector('[data-defer]').addEventListener('click', () => { s.close(); onPick('defer'); });
      },
    });
    return s;
  }

  /* 轮询识别任务；返回停止函数 */
  function pollJob(jobId, onUpdate) {
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      try {
        const res = await fetch('/api/recognize/jobs/' + encodeURIComponent(jobId), { credentials: 'same-origin' });
        if (res.ok) {
          const d = await res.json();
          if (d && d.ok && d.job) {
            onUpdate(d.job);
            if (d.job.status === 'done' || d.job.status === 'error') return;
          }
        }
      } catch (e) { /* 后端不可用：保持 pending，下次再续 */ }
      setTimeout(tick, 1800);
    };
    tick();
    return () => { stopped = true; };
  }
  SD.pollJob = pollJob;

  /* 断点续跑：扫描所有 pending 草稿，继续轮询其识别任务 */
  const _activeJobs = {};
  SD.resumeDraftJobs = function () {
    SD.todos().forEach((n) => {
      if (n.aiState !== 'pending' || !n.photo) return;
      /* 没有任务号（提交时网络就断了）：重新提交，而不是一直卡在「识别中」 */
      if (!n.aiJobId) { submitDraftJob(n, n.photo); return; }
      if (_activeJobs[n.aiJobId]) return;
      _activeJobs[n.aiJobId] = pollJob(n.aiJobId, (job) => {
        if (job.status === 'done') {
          SD.setDraftAi(n.id, { aiState: 'done', aiItems: (job.items || []).map((x) => ({ name: x.name, box: x.box || null })) });
          delete _activeJobs[n.aiJobId];
        } else if (job.status === 'error') {
          SD.setDraftAi(n.id, { aiState: 'error' });
          delete _activeJobs[n.aiJobId];
        }
      });
    });
  };

  /* 提交后台识别任务，完成后回写草稿节点；返回 Promise<void> */
  function submitDraftJob(node, data) {
    /* 不因 aiReady 为 false 就跳过请求：探测可能失败或滞后，
       直接发任务，由后端决定是否可用，失败再标 off（可在待办里重试） */
    fetch('/api/recognize/jobs', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ image: data }),
    }).then((r) => r.json()).then((d) => {
      if (!d || !d.ok || !d.job) throw new Error((d && d.error) || '识别不可用');
      aiReady = true; aiProbeAt = Date.now();
      SD.setDraftAi(node.id, { aiJobId: d.job.id });
      _activeJobs[d.job.id] = pollJob(d.job.id, (job) => {
        if (job.status === 'done') {
          SD.setDraftAi(node.id, { aiState: 'done', aiItems: (job.items || []).map((x) => ({ name: x.name, box: x.box || null })) });
          delete _activeJobs[d.job.id];
        } else if (job.status === 'error') {
          SD.setDraftAi(node.id, { aiState: 'error' });
          delete _activeJobs[d.job.id];
        }
      });
    }).catch(() => {
      probeAi(true);
      SD.setDraftAi(node.id, { aiState: 'off' });
    });
  }

  /* 待办里重试识别：重新提交任务并恢复 pending */
  SD.retryDraftAi = function (id) {
    const n = SD.get(id);
    if (!n || !n.draft || !n.photo) return false;
    SD.setDraftAi(id, { aiState: 'pending', aiItems: [], aiJobId: null });
    submitDraftJob(n, n.photo);
    return true;
  };

  /* 快捷创建：拍照 → 选位置 → 选「现在填写 / 先放待办」 */
  actions.quickCapture = function (ctx) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      input.remove();
      if (!f) return;
      let data;
      try {
        data = await compressImage(f);
      } catch (e) {
        UI.toast('这张照片读不出来，换一张试试');
        return;
      }

      /* 在某个储物单元页里拍的：照片就属于这个单元，不用再选位置 */
      const here = ctx && ctx.ownerId ? SD.get(ctx.ownerId) : null;
      const after = (place) => {
        openProcessPicker((mode) => {
          const name = defaultName(place.type, place.parentId);
          const node = SD.addNode({
            parentId: place.parentId, type: place.type, name, photo: data,
            draft: true, aiState: 'pending',
          });
          /* 记下这张照片的 id，识别结果的坐标入库时要指向它 */
          const first = SD.photos(node)[0];
          if (first && first.id) SD.setDraftAi(node.id, { aiPhotoId: first.id });
          submitDraftJob(node, data);
          if (mode === 'now') {
            /* 现在填写：打开补全表单，AI 结果识别完会自动填进清单 */
            actions.completeDraft(node.id);
          } else {
            UI.toast('已放入待办，正在后台识别…');
            SD.go('#/space/' + node.id);
          }
        }, place);
      };

      if (here) {
        after({ parentId: here.id, type: defaultChildType(here.id) });
      } else {
        openPlacePicker((place) => after(place));
      }
    });
    input.click();
  };

  /* 待办补全表单：改名/选类型/补备注 + 勾选 AI 识别结果入库 */
  actions.completeDraft = function (id) {
    const node = SD.get(id);
    if (!node) return;
    const isSpace = node.type === 'space';
    let aiListener = null;
    /* 识别结果的坐标是相对这张照片的；草稿可能没有 aiPhotoId（旧数据），退回封面 */
    const shotId = node.aiPhotoId ||
      ((SD.photos(node)[0] && SD.photos(node)[0].id) || '');
    /* 本次确认要入库的物品（由标注视图回填） */
    let picked = ((node.aiItems || [])).map((x) => ({
      name: x.name, box: x.box || null, sel: true,
    }));

    function itemsSummary() {
      const cur = SD.get(id);
      const st = cur ? cur.aiState : '';
      const n = picked.length;
      if (n) {
        return '<button type="button" class="an-open" data-open-annot>' +
          icon('grid', 16) + '<span>查看 / 调整物品标注（' + n + ' 样）</span>' + icon('chevron', 15) + '</button>';
      }
      return '<div class="an-open-empty">' +
        (st === 'pending' ? icon('wand', 14) + ' 正在识别，完成后可点开照片标注…' :
         st === 'error' ? '识别失败，可点「重新识别」或手动补备注' :
         st === 'off' ? '这次没能识别，可点「重新识别」或手动补备注' : '没有识别出物品') + '</div>' +
        (st === 'error' || st === 'off'
          ? '<button type="button" class="an-retry" data-retry>' + icon('spark', 14) + ' 重新识别</button>'
          : '');
    }

    const body =
      '<form class="sd-form" autocomplete="off">' +
        '<button type="button" class="sd-photo is-static an-photo-btn" data-open-annot>' +
          '<img class="sd-photo-img" src="' + (node.photo || '') + '" alt="">' +
          (node.photo ? '<span class="an-photo-tip">' + icon('grid', 13) + ' 点开看物品标注</span>' : '') +
        '</button>' +
        (isSpace
          ? '<label class="sd-field"><span>空间名称</span>' +
              '<input class="sd-input" name="name" maxlength="20" value="' + esc(node.name) + '"></label>'
          : '<div class="sd-field"><span>类型</span><div class="sd-chips">' + typeChips(node.type) + '</div></div>' +
            '<label class="sd-field"><span>名称</span>' +
              '<input class="sd-input" name="name" maxlength="20" value="' + esc(node.name) + '"></label>') +
        '<label class="sd-field"><span>备注 <em>放什么 / 怎么找</em></span>' +
          '<textarea class="sd-textarea" name="note" rows="3" maxlength="120" placeholder="例如：换季衣物，压缩袋装">' + esc(node.note) + '</textarea></label>' +
        '<div data-ai-field>' + itemsSummary() + '</div>' +
      '</form>';

    UI.sheet({
      title: '补全这个储物单元',
      body,
      foot:
        '<button class="sd-btn" data-cancel>取消</button>' +
        '<button class="sd-btn sd-btn-primary" data-save>保存</button>',
      onMount(root, close) {
        const form = root.querySelector('form');
        const nameInput = form.querySelector('[name=name]');
        let pickedType = node.type;
        root.querySelectorAll('.sd-chip').forEach((chip) => {
          chip.addEventListener('click', () => {
            pickedType = chip.dataset.type;
            root.querySelectorAll('.sd-chip').forEach((c) => c.classList.toggle('is-on', c === chip));
          });
        });

        function refreshSummary() {
          const field = root.querySelector('[data-ai-field]');
          if (field) field.innerHTML = itemsSummary();
          bindOpen();
          bindRetry();
        }
        function bindRetry() {
          const b = root.querySelector('[data-retry]');
          if (!b || b._bound) return;
          b._bound = true;
          b.addEventListener('click', (e) => {
            e.preventDefault();
            if (SD.retryDraftAi(id)) {
              refreshSummary();
              UI.toast('正在重新识别…');
            }
          });
        }
        function bindOpen() {
          root.querySelectorAll('[data-open-annot]').forEach((b) => {
            if (b._bound) return;
            b._bound = true;
            b.addEventListener('click', (e) => {
              e.preventDefault();
              openAnnotate({
                title: '物品标注',
                photo: SD.photoOf(node, { photoId: shotId }),
                items: picked,
                okText: '确定',
                onConfirm: (sel) => {
                  /* 保留未选中的（用户可能只想入库部分），但记录勾选状态 */
                  picked = sel;
                  refreshSummary();
                },
              });
            });
          });
        }

        /* 识别结果异步到达：把新结果并入标注数据 */
        function refreshAi() {
          const cur = SD.get(id);
          if (!cur) return;
          if (cur.aiState === 'pending') {
            /* 还在识别：只刷新提示文案，不动已选物品 */
            refreshSummary();
            return;
          }
          if (!picked.length && (cur.aiItems || []).length) {
            picked = cur.aiItems.map((x) => ({ name: x.name, box: x.box || null, sel: true }));
          }
          refreshSummary();
        }
        const onAi = (e) => { if (e.detail === id) refreshAi(); };
        aiListener = onAi;
        document.addEventListener('sd:draftai', onAi);
        bindOpen();
        bindRetry();

        root.querySelector('[data-cancel]').addEventListener('click', () => {
          document.removeEventListener('sd:draftai', onAi);
          close();
        });
        root.querySelector('[data-save]').addEventListener('click', async () => {
          document.removeEventListener('sd:draftai', onAi);
          const name = nameInput.value.trim() || node.name;
          const note = form.querySelector('[name=note]').value.trim();
          const patch = { name, note };
          if (!isSpace && pickedType !== node.type) patch.type = pickedType;
          /* 入库时把坐标绑到草稿那张照片上 */
          const list = picked.map((x) => ({
            name: x.name, box: x.box || null,
            photoId: x.box ? shotId : '',
          }));
          SD.finishDraft(node.id, patch);
          close();
          if (list.length) {
            const r = await SD.ingestItems(node.id, list);
            UI.toast(r.moved ? '已完成，迁移 ' + r.moved + ' 样' : '已完成');
          } else UI.toast('已完成');
        });
      },
      onClose() {
        if (aiListener) document.removeEventListener('sd:draftai', aiListener);
      },
    });
  };

  /* ---------------------------------------------------------
   * 8. 路由小工具
   * -------------------------------------------------------*/
  SD.parseHash = function () {
    const raw = (location.hash || '#/').replace(/^#/, '');
    const [path, qs] = raw.split('?');
    const seg = path.split('/').filter(Boolean);
    const query = {};
    (qs || '').split('&').filter(Boolean).forEach((kv) => {
      const [k, v] = kv.split('=');
      query[decodeURIComponent(k)] = decodeURIComponent(v || '');
    });
    return { seg, query, path };
  };

  SD.go = (hash) => { location.hash = hash; };

  SD.escape = esc;

  SD.dateText = function (ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const diff = Date.now() - ts;
    if (diff < 6e4) return '刚刚';
    if (diff < 36e5) return Math.floor(diff / 6e4) + ' 分钟前';
    if (diff < 864e5) return Math.floor(diff / 36e5) + ' 小时前';
    if (diff < 7 * 864e5) return Math.floor(diff / 864e5) + ' 天前';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  };
})(window);
