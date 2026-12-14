/* =========================================================
 * Demo B · 暗色快拍 逻辑
 * 底部 Tab：空间 / 找东西 / 拍照 / 我的
 * =======================================================*/
(function () {
  'use strict';
  const { icon, esc, TYPE, ui: UI, actions, go } = SD;
  const page = document.getElementById('page');

  const photoOr = (src, ico) =>
    src ? '<img src="' + src + '" alt="">' : '<div class="ph">' + icon(ico || 'camera', 26) + '</div>';

  /* 从空间照片里按物品坐标裁剪出缩略图（算法在 core.js，按照片真实比例取景） */
  const cropImg = SD.cropImg;
  /* 没有照片的物品用「文字图」代替（定义在 core.js，和待加入清单共用一套） */
  const textTile = SD.textTile;

  /* 物品缩略图 HTML：优先用「它自己那张照片」按坐标裁剪，否则用物品自带照片，都没有就文字图。
     box 可显式传入（多标记时用某一条标记的坐标），不传就用 item.box */
  function itemThumb(it, ownerPhoto, box) {
    const b = box || it.box;
    if (b && ownerPhoto) return cropImg(ownerPhoto, b, 'crop-thumb');
    if (it.photo) return '<img src="' + it.photo + '" alt="">';
    return textTile(it.name);
  }

  /* 完整链路：房间 › 空间 › 子空间 › 子空间（没有房间时从空间起） */
  function fullPathText(nodeId) {
    const path = SD.path(nodeId);
    const root = path[0];
    const room = root && root.roomId ? SD.getRoom(root.roomId) : null;
    return (room ? [room.name] : []).concat(path.map((n) => n.name)).join(' › ');
  }

  /* 只读标注层的统一配置：标题是「物品标注」气泡，副标题是完整链路。
     该单元拍过的照片按页展示，左右滑动翻照片、翻标记；
     同一物品名在多张照片上都被标过时，会合并成同一个勾选状态（以物品名为准）。 */
  function annotateOpts(ownerId, itemId, opts) {
    const owner = SD.get(ownerId);
    if (!owner) return null;
    const it = itemId ? (owner.items || []).find((x) => x.id === itemId) : null;
    /* 每张照片上有哪些物品的标记（按 photoId 归位；没有 photoId 的旧数据落到封面） */
    const photos = SD.photos(owner);
    const pages = photos.map((p) => {
      const items = (owner.items || [])
        .map((x) => ({ x, marks: SD.marksOf(owner, x).filter((m) => m.photo === p.data) }))
        .filter((e) => e.marks.length)
        .map((e) => ({ name: e.x.name, box: e.marks[0].box, sel: true }));
      return { photo: p.data, photoId: p.id || '', items: items };
    }).filter((pg) => pg.items.length || pg.photo);
    /* 当前这件物品所在的那一页作为初始页 */
    let page = 0;
    if (it) {
      const m = SD.markOf(owner, it);
      if (m) { const i = photos.findIndex((p) => p.data === m.photo); if (i >= 0) page = i; }
    }
    const base = {
      titleHTML: '<span class="an-badge">' + icon('grid', 11) + '物品标注</span>' +
        (it ? '<span class="an-name">' + esc(it.name) + '</span>' : ''),
      sub: icon('pin', 11) + esc(fullPathText(ownerId)),
      readonly: true,
      ownerId: ownerId,
      focusName: it ? it.name : '',
      page: page,
    };
    if (pages.length) return Object.assign(base, { pages: pages }, opts || {});
    return Object.assign(base, { photo: owner.photo || '', items: [] }, opts || {});
  }

  /* 点物品就地预览：直接弹照片标注，不用先进空间页。
     底部「查看空间详情」才跳过去。没有坐标/照片时退回编辑物品。
     已经在该空间页时不重复给这个按钮。 */
  function openItemPeek(ownerId, itemId) {
    const owner = SD.get(ownerId);
    if (!owner) return;
    const it = (owner.items || []).find((x) => x.id === itemId);
    if (!it) return;
    if (!SD.marksOf(owner, it).length) { actions.editItem(ownerId, itemId); return; }
    const here = curHash().indexOf('#/space/' + ownerId) === 0;
    SD.openAnnotate(annotateOpts(ownerId, itemId, here ? {} : {
      onDetail: () => go('#/space/' + ownerId + '?flash=' + itemId),
    }));
  }

  /* 结果区里所有「就地看物品」的按钮（物品卡位置行、空间卡命中行、猜你要找卡片） */
  function bindPeeks(root) {
    root.querySelectorAll('[data-peek]').forEach((b) => {
      if (b._peekBound) return;
      b._peekBound = true;
      b.addEventListener('click', (e) => {
        e.preventDefault();
        openItemPeek(b.dataset.owner, b.dataset.peek);
      });
    });
  }

  function screen(html) {
    page.innerHTML = '<div class="screen">' + html + '</div>';
    return page.firstElementChild;
  }

  /* camOwnerId：当前所在储物单元。有值时底部拍照默认记到这个单元里 */
  function tabbar(active, camOwnerId) {
    const tabs = [
      { k: 'home', href: '#/', ico: 'cabinet', label: '空间' },
      { k: 'search', href: '#/search', ico: 'search', label: '找东西' },
      { k: 'cam', cam: true },
      { k: 'recent', href: '#/recent', ico: 'spark', label: '最近' },
      { k: 'me', href: '#/me', ico: 'user', label: '我的' },
    ];
    return '<div class="tabbar">' + tabs.map((t) => {
      if (t.cam) {
        const label = camOwnerId ? '拍照记到这里' : '拍照记录';
        return '<button class="tab-cam" data-cam' +
          (camOwnerId ? ' data-cam-owner="' + esc(camOwnerId) + '"' : '') +
          ' aria-label="' + label + '">' + icon('camera', 26) + '</button>';
      }
      return '<a class="tab' + (active === t.k ? ' on' : '') + '" href="' + t.href + '">' +
        icon(t.ico, 21) + '<span>' + t.label + '</span></a>';
    }).join('') + '</div>';
  }

  function bindTab(el) {
    el.querySelector('[data-cam]')?.addEventListener('click', (e) => {
      const ownerId = e.currentTarget.getAttribute('data-cam-owner');
      actions.quickCapture(ownerId ? { ownerId } : null);
    });
    /* 底部 Tab 是顶层切换：重置返回栈 */
    el.querySelectorAll('.tabbar a.tab').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        navTab(a.getAttribute('href'));
      });
    });
  }

  /* =========================================================
   * 首页
   * =======================================================*/
  /* 收纳占比药丸：环形电量 + 百分比。pct=0~100 */
  function fillPillHTML(pct) {
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    const R = 8, C = 2 * Math.PI * R;           // 环半径 8，周长
    const off = C * (1 - p / 100);
    return (
      '<span class="fill-pill" title="占全部物品 ' + p + '%">' +
        '<span class="fill-ring">' +
          '<svg viewBox="0 0 22 22" width="22" height="22">' +
            '<circle class="ring-bg" cx="11" cy="11" r="' + R + '"></circle>' +
            '<circle class="ring-fg" cx="11" cy="11" r="' + R + '" ' +
              'stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '"></circle>' +
          '</svg>' +
        '</span>' +
        '<b>' + p + '<i>%</i></b>' +
      '</span>'
    );
  }

  /* 首页右上角状态区：离线 / 待办 / 临期 / 已过期并列显示，互不覆盖 */
  function heroStatusHTML() {
    const st = SD.stats();
    const list = SD.expiringList(30);
    const over = list.filter((e) => e.days < 0).length;
    const soon = list.length - over;
    const pills = [];
    if (navigator.onLine === false) {
      pills.push('<span class="hero-stat is-offline" aria-label="离线中">' + icon('wifiOff', 13) + '<b>离线</b></span>');
    }
    if (st.todos) {
      pills.push('<a class="hero-stat is-todo" href="#/todos">' + icon('spark', 13) +
        '<b>' + st.todos + '</b><span>待办</span></a>');
    }
    if (over) {
      pills.push('<a class="hero-stat is-over" href="#/expiring?f=over" aria-label="已过期 ' + over + ' 件">' + icon('bell', 13) +
        '<b>' + over + '</b><span>过期</span></a>');
    }
    if (soon) {
      pills.push('<a class="hero-stat is-soon" href="#/expiring?f=soon" aria-label="临期 ' + soon + ' 件">' + icon('clockTick', 13) +
        '<b>' + soon + '</b><span>临期</span></a>');
    }
    return pills.length ? '<div class="hero-status">' + pills.join('') + '</div>' : '';
  }

  function renderHome() {
    const spaces = SD.spaces();
    const st = SD.stats();

    const spaceCard = (s) => {
      const kids = SD.children(s.id);
      const items = SD.countItems(s.id);
      const dots = kids.slice(0, 6).map(() => '<i class="on"></i>').join('');
      const dr = SD.spaceDrafts(s.id);
      const pct = st.items ? (items / st.items) * 100 : 0;
      /* 有待办时显示两个状态：AI 识别完成数/待办总数、本空间待办数 */
      const status = dr.todos
        ? '<div class="card-status">' +
            '<span class="st ai" title="AI 已识别 / 待办">' + icon('wand', 11) + dr.aiDone + '/' + dr.todos + '</span>' +
            '<span class="st todo" title="本空间待办">' + icon('spark', 11) + '待办 ' + dr.todos + '</span>' +
          '</div>'
        : '';
      return (
        '<a class="bigcard" href="#/space/' + s.id + '" data-space-card="' + s.id + '">' +
          photoOr(s.photo, 'cabinet') +
          '<div class="veil"></div>' +
          fillPillHTML(pct) +
          (status || '<span class="cnt">' + items + ' 件</span>') +
          '<div class="info">' +
            '<h3>' + esc(s.name) + '</h3>' +
            '<p>' + (s.note ? esc(s.note) : kids.length + ' 个分区') + '</p>' +
            '<div class="dots">' + dots + '</div>' +
          '</div>' +
        '</a>'
      );
    };

    /* 有房间时按房间分组；无房间时平铺 */
    const hasRooms = SD.rooms().length > 0;
    let cards;
    if (hasRooms) {
      const groups = SD.spacesByRoom().filter((g) => g.spaces.length || g.room);
      cards = groups.map((g) => {
        const title = g.room ? esc(g.room.name) : '未分配';
        return (
          '<div class="room-group">' +
            '<div class="room-head">' +
              '<h2>' + title + '</h2>' +
              '<span>' + g.spaces.length + ' 个空间</span>' +
              '<button class="room-add" data-add-in-room="' + (g.room ? g.room.id : '') + '" aria-label="在此房间新建空间">' + icon('plus', 14) + '</button>' +
            '</div>' +
            '<div class="cards">' + g.spaces.map(spaceCard).join('') + '</div>' +
          '</div>'
        );
      }).join('');
    } else {
      cards = '<div class="cards">' + spaces.map(spaceCard).join('') + '</div>';
    }

    const el = screen(
      '<div class="scroll">' +
        '<div class="hero-head">' +
          '<div>' +
            '<div class="hi">Storage Directory</div>' +
            '<h1>东西都<em>在哪</em>？</h1>' +
            '<div class="sub">' +
              '<span>' + st.spaces + ' 个空间</span> · <span>' + st.units + ' 个分区</span> · <span>' + st.items + ' 件物品</span>' +
            '</div>' +
          '</div>' +
          heroStatusHTML() +
        '</div>' +

        '<a class="search-bar" href="#/search">' + icon('search', 19) +
          '<span>搜物品 / 备注 / 拼音</span><span class="k">搜索</span></a>' +

        cards +
      '</div>' +
      tabbar('home')
    );

    el.querySelector('[data-new]')?.addEventListener('click', () => actions.newSpace());
    el.querySelectorAll('[data-add-in-room]').forEach((b) =>
      b.addEventListener('click', () => {
        const rid = b.dataset.addInRoom;
        rid ? actions.newSpaceInRoom(rid) : actions.newSpace();
      }));
    bindSpaceDoubleTap(el);
    bindTab(el);
  }

  /* 空间卡片双击：弹出快捷菜单（切换房间 / 删除空间）。
     Safari 长按会先弹系统的「拷贝 / 共享」，所以改用双击。
     单击仍进空间，只是延后一拍再跳，好让第二下能把跳转取消掉。
     300ms 跟 iOS 自己的双击窗口对齐，再短就会把双击拆成两次单击。 */
  const DBL_TAP_MS = 300;
  let pendingTap = null;

  function bindSpaceDoubleTap(root) {
    root.querySelectorAll('[data-space-card]').forEach((card) => {
      card.addEventListener('click', (e) => {
        const id = card.dataset.spaceCard;
        /* 键盘回车 / 读屏软件触发没有「第二下」，交给 <a> 自己跳 */
        if (e.detail === 0) return;
        e.preventDefault();
        if (pendingTap && pendingTap.id === id) {
          clearTimeout(pendingTap.timer);
          pendingTap = null;
          if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {}
          openSpaceMenu(id);
          return;
        }
        if (pendingTap) clearTimeout(pendingTap.timer);
        pendingTap = {
          id,
          timer: setTimeout(() => {
            pendingTap = null;
            /* 这一拍里已经切走、弹了菜单或开了弹层，就别再把人拽进空间 */
            if (curHash() !== '#/' ||
                document.querySelector('.card-menu-mask') ||
                document.querySelector('.sd-backdrop')) return;
            location.hash = '#/space/' + id;
          }, DBL_TAP_MS),
        };
      });
    });
  }

  /* 滑动确认胶囊：整块向右拖到底才触发，防止误触 */
  function slideHTML(cls, icoName, label, sub) {
    return '<div class="cm-slide ' + (cls || '') + '" data-slide>' +
        '<div class="cm-slide-fill"></div>' +
        '<div class="cm-slide-label">' +
          '<span class="cm-ico">' + icon(icoName, 18) + '</span>' + esc(label) +
          (sub ? '<span class="cm-sub">' + esc(sub) + '</span>' : '') +
        '</div>' +
        '<div class="cm-slide-hint">滑动</div>' +
        '<div class="cm-slide-knob">' + icon('chevron', 18) + '</div>' +
      '</div>';
  }

  function bindSlide(el, onDone) {
    const knob = el.querySelector('.cm-slide-knob');
    const fill = el.querySelector('.cm-slide-fill');
    const label = el.querySelector('.cm-slide-label');
    const hint = el.querySelector('.cm-slide-hint');
    let startX = 0, dx = 0, max = 0, active = false, done = false;

    const setX = (x) => {
      dx = x;
      knob.style.transform = 'translateX(' + x + 'px)';
      fill.style.width = (52 + x) + 'px';
      label.style.opacity = String(Math.max(0.55, 1 - x / Math.max(1, max)));
      hint.style.opacity = String(Math.max(0, 1 - x / 24));
    };
    const finish = () => {
      done = true; active = false;
      el.classList.remove('is-drag');
      el.classList.add('is-done');
      setX(max);
      if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {}
      setTimeout(onDone, 170);
    };

    el.addEventListener('pointerdown', (e) => {
      if (done) return;
      active = true;
      startX = e.clientX;
      max = Math.max(40, el.clientWidth - 56);
      el.classList.add('is-drag');
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      if (!active || done) return;
      setX(Math.max(0, Math.min(max, e.clientX - startX)));
      if (dx >= max * 0.9) finish();
    });
    const cancel = () => {
      if (!active) return;
      active = false;
      el.classList.remove('is-drag');
      setX(0);
    };
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
  }

  /* 空间快捷菜单：双击卡片后浮出（遮罩变暗 + 滑动确认胶囊） */
  function openSpaceMenu(id) {
    const space = SD.get(id);
    if (!space) return;
    const roomName = space.roomId && SD.getRoom(space.roomId) ? SD.getRoom(space.roomId).name : '未分配';

    const back = document.createElement('div');
    back.className = 'card-menu-mask';
    back.innerHTML =
      '<div class="card-menu">' +
        slideHTML('', 'grid', '切换房间', roomName) +
        slideHTML('', 'edit', '编辑空间', '') +
        slideHTML('is-danger', 'trash', '删除空间', '') +
      '</div>';
    document.body.appendChild(back);

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      back.classList.remove('on');
      setTimeout(() => back.remove(), 220);
    };

    back.addEventListener('click', (e) => { if (e.target === back) close(); });
    const slides = back.querySelectorAll('[data-slide]');
    bindSlide(slides[0], () => { close(); openRoomSwitch(id); });
    bindSlide(slides[1], () => { close(); actions.editNode(id); });
    bindSlide(slides[2], () => { close(); actions.deleteNode(id); });

    requestAnimationFrame(() => back.classList.add('on'));
    return { close };
  }

  /* 切换空间所属房间 */
  function openRoomSwitch(spaceId) {
    const space = SD.get(spaceId);
    if (!space) return;
    const rooms = SD.rooms();
    const cur = space.roomId || '';
    const items = [{ id: '', name: '未分配' }].concat(rooms.map((r) => ({ id: r.id, name: r.name })));
    const s = UI.sheet({
      title: '把「' + space.name + '」放到',
      body: '<div class="rm-list">' + items.map((r) =>
        '<button class="rm-row" data-pick="' + r.id + '"' + (r.id === cur ? ' data-cur' : '') + '>' +
          '<span class="rm-name">' + esc(r.name) + (r.id === cur ? '<em>当前</em>' : '') + '</span>' +
          (r.id === cur ? icon('check', 16) : icon('chevron', 15)) +
        '</button>').join('') +
        '<button class="rm-row rm-add-row" data-new-room>' + icon('plus', 16) + '<span class="rm-name">新建房间</span></button>' +
      '</div>',
      onMount(root, close) {
        root.querySelectorAll('[data-pick]').forEach((b) =>
          b.addEventListener('click', () => {
            SD.updateNode(spaceId, { roomId: b.dataset.pick || null });
            close();
            UI.toast('已切换房间');
            route();
          }));
        root.querySelector('[data-new-room]').addEventListener('click', async () => {
          const exist = SD.rooms().map((x) => x.name);
          const name = await UI.prompt({
            title: '新建房间', label: '房间名称', placeholder: '例如：客厅、卧室', okText: '创建',
            presets: SD.ROOM_PRESETS.filter((p) => exist.indexOf(p) < 0),
          });
          if (name == null) return;
          const r = SD.addRoom(name.trim() || '新房间');
          SD.updateNode(spaceId, { roomId: r.id });
          close();
          UI.toast('已移到「' + r.name + '」');
          route();
        });
      },
    });
    return s;
  }

  /* =========================================================
   * 空间详情
   * =======================================================*/
  function renderSpace(id, flashItem) {
    const node = SD.get(id);
    if (!node) { go('#/'); return; }
    const path = SD.path(id);
    const kids = SD.children(id);
    const items = node.items || [];

    /* 顶栏标题写完整层级：房间 › 空间 › 子空间 › 当前，当前这一级最醒目。
       上级都能点回对应空间；放不下时从最远的祖先收起：
       能保住「房间 + 上一级」就留两段，否则只留「… › 上一级」 */
    const room = path[0] && path[0].roomId ? SD.getRoom(path[0].roomId) : null;
    const chain = (room ? [room.name] : []).concat(path.map((n) => n.name));
    const entries = (room ? [{ name: room.name, id: '' }] : [])
      .concat(path.slice(0, -1).map((n) => ({ name: n.name, id: n.id })));
    const cost = (list) =>
      list.reduce((s, e) => s + (e === '…' ? 1.5 : e.name.length), 0) + node.name.length * 1.25;
    let parts = entries;
    if (entries.length > 1 && cost(entries) > 20) {
      const two = [entries[0], '…', entries[entries.length - 1]];
      parts = cost(two) <= 20 ? two : ['…', entries[entries.length - 1]];
    }
    const titleHTML =
      parts.map((p) => {
        if (p === '…') return '<span class="anc cut">…<i>›</i></span>';
        const inner = '<span class="nm">' + esc(p.name) + '</span><i>›</i>';
        return p.id
          ? '<a class="anc" href="#/space/' + p.id + '">' + inner + '</a>'
          : '<span class="anc">' + inner + '</span>';
      }).join('') +
      '<b>' + esc(node.name) + '</b>';

    const topbar =
      '<div class="topbar">' +
        '<button class="tb-btn" data-back>' + icon('back', 19) + '</button>' +
        '<div class="tb-title tb-path" title="' + esc(chain.join(' › ')) + '">' + titleHTML + '</div>' +
        (node.draft
          ? '<button class="tb-todo" data-complete>' + icon('spark', 13) + '<span>待办</span></button>'
          : '') +
        '<button class="tb-btn" data-edit>' + icon('edit', 18) + '</button>' +
      '</div>';


    const units = kids.length
      ? '<div class="sect-head" id="sec-units"><h3>分区</h3><span>' + kids.length + ' 个</span></div>' +
        '<div class="ulist">' +
          kids.map((k) => {
            const kn = SD.children(k.id).length;
            const ki = SD.countItems(k.id);
            return (
              '<a class="uitem" href="#/space/' + k.id + '">' +
                '<div class="ph-box">' +
                  (k.photo ? '<img src="' + k.photo + '" alt="">' : icon(TYPE[k.type].icon, 22)) +
                  '<span class="badge">' + icon(TYPE[k.type].icon, 11) + '</span>' +
                '</div>' +
                '<div class="txt">' +
                  '<h4>' + esc(k.name) + '<span class="ty">' + TYPE[k.type].label + '</span></h4>' +
                  '<p>' + (k.note ? esc(k.note) : '还没有备注') + '</p>' +
                  '<div class="mini-meta">' +
                    (kn ? '<span>' + kn + ' 个子分区</span>' : '') +
                    '<span>' + ki + ' 件物品</span>' +
                  '</div>' +
                '</div>' +
                '<span class="arrow">' + icon('chevron', 18) + '</span>' +
              '</a>'
            );
          }).join('') +
        '</div>'
      : ''; /* 无分区时不占位 */

    const itemRows = items.length
      ? '<div class="sect-head" id="sec-items"><h3>放在这里的东西</h3><span>' + items.length + ' 件</span></div>' +
        '<div class="ilist">' +
          items.map((it) => {
            const marks = SD.marksOf(node, it);
            const m0 = marks[0] || null;
            const expDays = it.expireAt ? SD.daysUntil(it.expireAt) : null;
            return (
            '<div class="irow' + (flashItem === it.id ? ' is-flash' : '') + '" data-item="' + it.id + '">' +
              '<div class="ph-s">' + itemThumb(it, m0 ? m0.photo : '') + '</div>' +
              '<div class="txt">' +
                '<h4>' + esc(it.name) + '<span class="q">×' + it.qty + '</span>' +
                  (it.belong ? '<span class="belong-badge">' + esc(SD.belongLabel(it.belong)) + '</span>' : '') +
                  (expDays == null ? '' : '<span class="exp-badge' + (expDays < 0 ? ' is-over' : (expDays <= 7 ? ' is-soon' : '')) + '">' +
                    icon('clock', 10) + esc(SD.expireText(expDays)) + '</span>') +
                  (marks.length
                    ? '<span class="has-mark">' + icon('pin', 11) + '已标注' +
                        (marks.length > 1 ? ' ' + marks.length + ' 处' : '') + '</span>'
                    : '') + '</h4>' +
                (it.note ? '<p>' + esc(it.note) + '</p>' : '') +
              '</div>' +
              '<button class="pen" data-edit-item aria-label="编辑">' + icon('edit', 15) + '</button>' +
            '</div>');
          }).join('') +
        '</div>'
      : '';

    const boxedItems = items.filter((it) => SD.marksOf(node, it).length > 0);
    const canAnnotate = boxedItems.length > 0;
    /* 拍过的照片都留着：多张时在封面下排一条，点开看那张上的标注 */
    const photos = SD.photos(node);
    const photoStrip = photos.length > 1
      ? '<div class="shot-strip">' +
          photos.map((p, i) => {
            const n = (node.items || []).filter((it) => SD.marksOf(node, it).some((m) => m.photo === p.data)).length;
            return '<button type="button" class="shot' + (i === 0 ? ' on' : '') + '" data-shot="' + i + '">' +
              '<img src="' + p.data + '" alt="">' +
              (n ? '<span class="shot-n">' + n + '</span>' : '') +
            '</button>';
          }).join('') +
        '</div>'
      : '';
    const el = screen(
      topbar +
      '<div class="scroll">' +
        '<div class="detail-hero' + (node.photo ? '' : ' no-photo') + (canAnnotate ? ' is-annotatable' : '') + '"' + (canAnnotate ? ' data-annotate role="button"' : '') + '>' + photoOr(node.photo, TYPE[node.type].icon) +
          '<div class="veil"></div>' +
          '<span class="kind-chip">' + icon(TYPE[node.type].icon, 12) + TYPE[node.type].label + '</span>' +
          (canAnnotate ? '<span class="annot-tip">' + icon('grid', 12) + ' 看物品标注</span>' : '') +
          (node.note
            ? '<div class="cap"><p>' + esc(node.note) + '</p></div>'
            : '') +
        '</div>' +
        photoStrip +
        '<div class="metrics">' +
          '<button class="metric" data-scroll="sec-units"><b>' + kids.length + '</b><small>分区</small></button>' +
          '<button class="metric" data-scroll="sec-items"><b>' + items.length + '</b><small>直接放的物品</small></button>' +
          '<button class="metric metric-items" data-all-items><b>' + SD.countItems(id) + '</b><small>物品总数</small></button>' +
        '</div>' +
        '<div class="addbar">' +
          '<div class="addbar-main">' +
            '<button class="abtn ai" data-smart-add>' + icon('wand', 15) + '拍照记</button>' +
            '<button class="abtn solid" data-add-item>' + icon('plus', 15) + '记物品</button>' +
          '</div>' +
          '<div class="addbar-units">' +
            '<span class="addbar-label">加分区</span>' +
            '<button class="abtn" data-add="layer">' + icon('layer', 14) + '层</button>' +
            '<button class="abtn" data-add="drawer">' + icon('drawer', 14) + '抽屉</button>' +
            '<button class="abtn" data-add="box">' + icon('box', 14) + '储物箱</button>' +
            '<button class="abtn" data-add="grid">' + icon('grid', 14) + '格子</button>' +
          '</div>' +
        '</div>' +
        units +
        itemRows +
        '<div style="height:14px"></div>' +
      '</div>' +
      tabbar('', id)
    );

    el.querySelector('[data-back]').addEventListener('click', () => {
      /* 有历史就按来路返回；否则回父空间/首页 */
      back(node.parentId ? '#/space/' + node.parentId : '#/');
    });
    el.querySelector('[data-edit]').addEventListener('click', () =>
      node.draft ? actions.completeDraft(id) : actions.editNode(id));
    el.querySelector('[data-complete]')?.addEventListener('click', () => actions.completeDraft(id));
    el.querySelectorAll('[data-add]').forEach((b) =>
      b.addEventListener('click', () => actions.addUnit(id, b.dataset.add)));
    el.querySelectorAll('[data-add-item]').forEach((b) =>
      b.addEventListener('click', () => actions.addItem(id)));
    el.querySelectorAll('[data-smart-add]').forEach((b) =>
      b.addEventListener('click', () => actions.smartAdd(id)));
    el.querySelectorAll('[data-item]').forEach((r) => {
      const it = items.find((x) => x.id === r.dataset.item);
      const pen = r.querySelector('[data-edit-item]');
      /* 点铅笔：直接编辑 */
      pen.addEventListener('click', (e) => { e.stopPropagation(); actions.editItem(id, r.dataset.item); });
      /* 点整行：有标注坐标 → 在照片标注里定位；否则编辑 */
      r.addEventListener('click', () => {
        if (it && SD.marksOf(node, it).length) openItemPeek(id, r.dataset.item);
        else actions.editItem(id, r.dataset.item);
      });
    });
    el.querySelector('[data-annotate]')?.addEventListener('click', () => {
      SD.openAnnotate(annotateOpts(id, null));
    });
    /* 照片条：点某张就从那张开始，看整组照片的标注（可左右翻） */
    el.querySelectorAll('[data-shot]').forEach((b) =>
      b.addEventListener('click', () => {
        const i = parseInt(b.dataset.shot, 10);
        SD.openAnnotate(annotateOpts(id, null, { page: i }));
      }));
    /* 指标：点「分区」/「直接放的物品」滚动定位；点「物品总数」打开物品视角 */
    el.querySelectorAll('[data-scroll]').forEach((b) =>
      b.addEventListener('click', () => {
        const target = el.querySelector('#' + b.dataset.scroll);
        const scroller = el.querySelector('.scroll');
        if (target && scroller) {
          const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 8;
          /* 优先平滑滚动；不支持时退回直接赋值 */
          try { scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); }
          catch (e) { scroller.scrollTop = Math.max(0, top); }
          /* 兜底：若 smooth 未生效（部分 WebView），动画结束位置不对则直接跳 */
          setTimeout(() => {
            if (Math.abs(scroller.scrollTop - top) > 4 && Math.abs(scroller.scrollTop - Math.max(0, top)) > 4) {
              scroller.scrollTop = Math.max(0, top);
            }
          }, 400);
        } else {
          UI.toast(b.dataset.scroll === 'sec-units' ? '还没有分区' : '这里还没有物品');
        }
      }));
    el.querySelector('[data-all-items]')?.addEventListener('click', () => {
      go('#/spaceitems/' + id);
    });
    bindTab(el);

    if (flashItem) {
      setTimeout(() => {
        const t = el.querySelector('[data-item="' + flashItem + '"]');
        if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 250);
    }
  }

  /* =========================================================
   * 物品视角：某单元（含所有子层）的全部物品，图片墙
   * =======================================================*/
  function renderSpaceItems(nodeId) {
    const node = SD.get(nodeId);
    if (!node) { go('#/'); return; }
    const path = SD.path(nodeId);
    const ancestors = path.slice(0, -1);

    /* 收集该单元子树里的所有物品，带上所属节点（用于路径与裁剪） */
    const subtree = [node];
    const collectKids = (id) => SD.children(id).forEach((k) => { subtree.push(k); collectKids(k.id); });
    collectKids(nodeId);
    const rows = [];
    subtree.forEach((n) => (n.items || []).forEach((it) => rows.push({ it, owner: n })));
    rows.sort((a, b) => (b.it.createdAt || 0) - (a.it.createdAt || 0));

    const cards = rows.map(({ it, owner }) => {
      const marks = SD.marksOf(owner, it);
      const boxed = marks.length > 0;
      const thumb = itemThumb(it, marks.length ? marks[0].photo : '');
      const pathText = fullPathText(owner.id);
      return (
        '<button class="hit-card' + (boxed ? ' has-mark' : '') + '" data-item="' + it.id + '" data-owner="' + owner.id + '"' + (boxed ? ' data-boxed' : '') + '>' +
          '<div class="hit-img">' + thumb +
            '<div class="grad"></div>' +
            (boxed ? '<span class="mark-badge">' + icon('pin', 11) + (marks.length > 1 ? marks.length + ' 处' : '定位') + '</span>' : '') +
            (it.qty > 1 ? '<span class="qty">×' + it.qty + '</span>' : '') +
            '<span class="nm">' + esc(it.name) + '</span>' +
          '</div>' +
          '<div class="hit-note">' + esc(pathText) + '</div>' +
        '</button>'
      );
    }).join('');

    const empty = '<div class="hit-empty">' + icon('box', 34) +
      '<p>这个单元里还没有物品<br>点上方「记物品」或「拍照记」开始</p></div>';

    const el = screen(
      '<div class="hit-head">' +
        '<div class="hit-top">' +
          '<button class="hit-back" data-back aria-label="返回">' + icon('back', 18) + '</button>' +
          '<div class="hit-title">' +
            '<h2>' + esc(node.name) + ' · 物品</h2>' +
            (ancestors.length
              ? '<div class="pth">' + icon('pin', 11) + esc(ancestors.map((p) => p.name).join(' › ')) + '</div>'
              : '') +
          '</div>' +
          '<a class="hit-count" href="#/space/' + nodeId + '">共' + rows.length + '件</a>' +
        '</div>' +
      '</div>' +
      '<div class="scroll">' +
        (rows.length
          ? '<div class="hit-grid">' + cards + '</div><div style="height:16px"></div>'
          : empty) +
      '</div>' +
      tabbar('', nodeId)
    );

    el.querySelector('[data-back]').addEventListener('click', () => back('#/space/' + nodeId));
    el.querySelectorAll('[data-item]').forEach((c) => {
      c.addEventListener('click', () => {
        if (c.dataset.boxed) openItemPeek(c.dataset.owner, c.dataset.item);
        else actions.editItem(c.dataset.owner, c.dataset.item);
      });
    });
    bindTab(el);
  }

  /* =========================================================
   * 搜索
   * =======================================================*/
  /* =========================================================
   * 搜索结果数据：一次算好两种维度
   * =======================================================*/
  function collect(q) {
    const raw = SD.search(q);
    const items = raw.filter((r) => r.kind === 'item');

    /* --- 按空间聚合：一个地方一条 --- */
    const smap = new Map();
    raw.forEach((r) => {
      if (!smap.has(r.node.id)) smap.set(r.node.id, { node: r.node, path: r.path, items: [], self: false });
      const g = smap.get(r.node.id);
      if (r.kind === 'item') g.items.push(r.item);
      else g.self = true;
    });
    const spaces = Array.from(smap.values())
      .sort((a, b) => (b.items.length - a.items.length) || (a.path.length - b.path.length));

    /* --- 按物品聚合：同名的算同一种东西（以物品名为准） --- */
    const imap = new Map();
    items.forEach((r) => {
      const key = r.item.name;
      if (!imap.has(key)) imap.set(key, { name: key, photo: r.item.photo, qty: 0, places: [], marks: 0 });
      const g = imap.get(key);
      g.qty += r.item.qty || 1;
      g.places.push({ node: r.node, path: r.path, item: r.item });
      g.marks += SD.marksOf(r.node, r.item).length;
      if (!g.photo && r.item.photo) g.photo = r.item.photo;
    });
    const byItem = Array.from(imap.values())
      .sort((a, b) => (b.places.length - a.places.length) || (b.qty - a.qty));

    /* --- 空间维度统计（chip） --- */
    const cnt = new Map();
    raw.forEach((r) => {
      const root = r.path[0];
      if (root) cnt.set(root.id, (cnt.get(root.id) || 0) + 1);
    });
    const spaceChips = Array.from(cnt.entries())
      .map(([id, n]) => ({ id, n, node: SD.get(id) }))
      .filter((x) => x.node);

    return { raw, items, spaces, byItem, spaceChips };
  }

  /* 空间卡：路径只写一次，物品列在卡里 */
  function spaceCard(g, q) {
    const node = g.node;
    const ancestors = g.path.slice(0, -1);
    const kids = SD.children(node.id).length;

    const photoItems = g.items.filter((it) => it.photo || SD.marksOf(node, it).length);
    const strip = photoItems.length
      ? '<div class="sres-strip">' +
          photoItems.slice(0, 4).map((it) => {
            const m = SD.markOf(node, it);
            return '<span class="s">' + itemThumb(it, m ? m.photo : '') + '</span>';
          }).join('') +
          (photoItems.length > 4 ? '<span class="more">+' + (photoItems.length - 4) + '</span>' : '') +
        '</div>'
      : '';

    const items = g.items.length
      ? '<div class="sres-items">' +
          g.items.slice(0, 4).map((it) =>
            '<button type="button" class="sres-item" data-peek="' + it.id + '" data-owner="' + node.id + '">' +
              '<span class="dt"></span>' +
              '<span class="nm">' + SD.highlight(it.name, q) + '</span>' +
              '<span class="q">×' + it.qty + '</span>' +
              (it.note ? '<span class="nt">' + esc(it.note) + '</span>' : '') +
            '</button>'
          ).join('') +
          (g.items.length > 4
            ? '<div class="sres-item"><span class="dt"></span><span class="nt" style="color:#a89e93">还有 ' +
              (g.items.length - 4) + ' 件…</span></div>'
            : '') +
        '</div>'
      : '';

    const self = g.self
      ? '<div class="sres-self">' + icon('check', 13) +
          '<span>这个' + TYPE[node.type].label + '本身命中了「' + esc(q) + '」</span></div>'
      : '';

    return (
      '<div class="sres-card" data-hits="' + esc('#/hits/' + node.id + '?q=' + encodeURIComponent(q)) + '">' +
        '<div class="sres-head">' +
          '<div class="sres-thumb">' +
            (node.photo ? '<img src="' + node.photo + '" alt="">' : icon(TYPE[node.type].icon, 19)) +
            '<span class="bd">' + icon(TYPE[node.type].icon, 10) + '</span>' +
          '</div>' +
          '<div class="sres-loc">' +
            '<div class="sres-path">' +
              (ancestors.length
                ? ancestors.map((p, i) =>
                    (i ? '<span class="sep">›</span>' : '') + '<span>' + esc(p.name) + '</span>'
                  ).join('') + '<span class="sep">›</span>'
                : '') +
              '<b>' + SD.highlight(node.name, q) + '</b>' +
            '</div>' +
            '<div class="sres-meta">' +
              '<span class="ty">' + TYPE[node.type].label + '</span>' +
              (g.items.length ? '<span>' + g.items.length + ' 件命中</span>' : '') +
              (kids ? '<span>' + kids + ' 个分区</span>' : '') +
            '</div>' +
          '</div>' +
          '<span class="sres-go">' + icon('chevron', 17) + '</span>' +
        '</div>' +
        (strip || items ? '<div class="sres-body">' + strip + items + '</div>' : '') +
        self +
      '</div>'
    );
  }

  /* 物品卡：一张图 + 它在哪几个地方 */
  function itemCard(g, q, openSet) {
    const open = g.places.length === 1 || openSet.has(g.name);
    const locHTML = (p) => {
      const ancestors = p.path.slice(0, -1);
      return '<button type="button" class="iloc" data-peek="' + p.item.id + '" data-owner="' + p.node.id + '">' +
        '<span class="dot"></span>' +
        '<span class="pth">' +
          (ancestors.length
            ? ancestors.map((a, i) => (i ? '<i>›</i>' : '') + esc(a.name)).join('') + '<i>›</i>'
            : '') +
          '<b>' + esc(p.node.name) + '</b>' +
        '</span>' +
        '<span class="q">×' + p.item.qty + '</span>' +
        '<span class="go">' + icon('chevron', 14) + '</span>' +
      '</button>';
    };

    const hidden = g.places.length > 2 && !open ? g.places.length - 2 : 0;
    const shown = hidden ? g.places.slice(0, 2).map(locHTML).join('') : g.places.map(locHTML).join('');

    const more = hidden
      ? '<button class="iloc more" data-open="' + esc(g.name) + '">' +
          icon('plus', 13) + '<span>还有 ' + hidden + ' 个地方</span></button>'
      : (g.places.length > 2 && open
        ? '<button class="iloc more" data-close="' + esc(g.name) + '"><span>收起</span></button>'
        : '');

    /* 缩略图：优先用「有坐标的位置」从其空间照片裁剪；同名多标记时显示张数 */
    const markedPlaces = g.places.filter((p) => SD.marksOf(p.node, p.item).length);
    const totalMarks = markedPlaces.reduce((s, p) => s + SD.marksOf(p.node, p.item).length, 0);
    const cropPlace = markedPlaces[0];
    const thumbHTML = cropPlace
      ? (() => { const m = SD.markOf(cropPlace.node, cropPlace.item); return cropImg(m.photo, m.box, 'hit-crop'); })()
      : (g.photo ? '<img src="' + g.photo + '" alt="">' : textTile(g.name));
    const thumbCls = totalMarks ? ' is-tappable' : '';
    const thumbAttr = totalMarks
      ? ' data-marks="' + esc(g.name) + '" role="button" aria-label="看标注"'
      : '';

    return (
      '<div class="ires-card">' +
        '<div class="ires-top">' +
          '<div class="ires-thumb' + thumbCls + '"' + thumbAttr + '>' + thumbHTML +
            (totalMarks > 1 ? '<span class="ires-marks-n">' + totalMarks + ' 处</span>' : '') +
          '</div>' +
          '<div class="ires-main">' +
            '<div class="ires-name">' + SD.highlight(g.name, q) + '<span class="q">×' + g.qty + '</span></div>' +
            '<div class="ires-sub">在 ' + g.places.length + ' 个地方' +
              (totalMarks ? ' · 有 ' + totalMarks + ' 处标注' : '') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="ires-locs">' + shown + more + '</div>' +
      '</div>'
    );
  }

  /* 同名物品的全部标记，聚合成「可左右翻的照片页」：一张照片一页，只放这个名字的标记 */
  function marksPagesFor(name) {
    const pages = [];
    const seen = new Set();
    SD.all().forEach((n) => {
      (n.items || []).forEach((it) => {
        if (it.name !== name) return;
        SD.marksOf(n, it).forEach((m) => {
          const key = m.photo + '|' + m.box.join(',');
          if (seen.has(key)) return;
          seen.add(key);
          const pg = pages.find((p) => p.photo === m.photo);
          if (pg) pg.items.push({ name: it.name, box: m.box });
          else pages.push({ photo: m.photo, items: [{ name: it.name, box: m.box }] });
        });
      });
    });
    return pages;
  }

  /* =========================================================
   * 猜你要找：真实物品的横向卡片流
   * 排序 = 北京时间时段规则（本地，离线可用）
   *      → 服务端一次算好全天各时段的完整排序并缓存，这里按当前时段查表
   * =======================================================*/
  const SUG_PLAN_TTL = 6 * 60 * 60 * 1000;  // 拿到 AI 排序后本地沿用 6 小时
  const SUG_RETRY = 5 * 60 * 1000;          // 只有本地规则时，顺手重问缓存的最小间隔
  const sugState = { key: '', plan: null, at: 0, failedAt: 0, pending: false };

  /* 北京时间，不依赖设备时区 */
  function beijingHour() {
    return (new Date().getUTCHours() + 8) % 24;
  }

  /* 当前时段名，与 service 端 SUGGEST_SLOTS 一一对应 */
  function beijingSlot(hour) {
    const h = hour === undefined ? beijingHour() : hour;
    if (h < 5) return '深夜';
    if (h < 9) return '早上';
    if (h < 11) return '上午';
    if (h < 14) return '中午';
    if (h < 18) return '下午';
    if (h < 21) return '晚上';
    return '夜里';
  }

  /* 时段常识：这些词命中的物品，此刻更可能被找 */
  const SUG_RULES = [
    { from: 5, to: 9, words: ['牙刷', '牙膏', '洗面奶', '毛巾', '剃须', '钥匙', '钱包', '伞', '通勤', '卡', '早餐', '眼镜'] },
    { from: 9, to: 11, words: ['充电线', '充电器', '笔记本', '电脑', '钥匙', '文件', '耳机'] },
    { from: 11, to: 14, words: ['餐具', '饭盒', '水杯', '筷子', '药', '纸巾'] },
    { from: 14, to: 18, words: ['螺丝刀', '工具', '胶带', '充电线', '剪刀', '电池', '快递'] },
    { from: 18, to: 21, words: ['锅', '调料', '洗衣液', '垃圾袋', '睡衣', '围裙', '碗'] },
    { from: 21, to: 24, words: ['药', '水杯', '充电线', '眼罩', '耳塞', '睡衣', '体温计'] },
    { from: 0, to: 5, words: ['药', '水杯', '体温计', '手电', '纸巾'] },
  ];

  function sugScore(name, hour) {
    const hit = SUG_RULES.filter((r) => hour >= r.from && hour < r.to);
    let s = 0;
    hit.forEach((r) => r.words.forEach((w) => { if (name.indexOf(w) >= 0) s += 3; }));
    return s;
  }

  /* 同名（完全一致，颜色后缀算不同）合并成一张卡 */
  function sugGroups() {
    const map = new Map();
    SD.all().forEach((n) => {
      (n.items || []).forEach((it) => {
        const nm = String(it.name || '').trim();
        if (!nm) return;
        const k = nm.toLowerCase();
        let g = map.get(k);
        if (!g) {
          const m0 = SD.markOf(n, it);
          g = { name: nm, qty: 0, owners: new Set(), lastAt: 0, ownerId: n.id,
            ownerPhoto: m0 ? m0.photo : '', item: it, box: m0 ? m0.box : null };
          map.set(k, g);
        }
        g.qty += it.qty || 1;
        g.owners.add(n.id);
        g.lastAt = Math.max(g.lastAt, it.createdAt || 0);
        /* 缩略图优先用有坐标的那条，从它自己那张照片里裁出真实位置 */
        const m = SD.markOf(n, it);
        if (m && !g.box) {
          g.ownerId = n.id; g.ownerPhoto = m.photo; g.item = it; g.box = m.box;
        }
      });
    });
    /* places 按「不同储物单元」算，同一格里记两条不该算两个地方 */
    return Array.from(map.values()).map((g) => Object.assign(g, { places: g.owners.size }));
  }

  /* 当前时段的服务端排序；时段边界由服务端下发，这里只按小时匹配。
     没有计划就用本地规则打分，行为与以前一致 */
  function sugOrder() {
    const plan = sugState.plan;
    if (!plan) return null;
    const hour = beijingHour();
    const segs = plan.segments && plan.segments.length ? plan.segments : null;
    let label = null;
    if (segs) {
      const seg = segs.find((s) => hour >= s.from && hour < s.to);
      label = seg ? seg.name : null;
    } else {
      label = beijingSlot(hour);
    }
    const list = label && plan.slots ? plan.slots[label] : null;
    return Array.isArray(list) && list.length ? list : null;
  }

  function sugSort(groups) {
    const hour = beijingHour();
    const order = sugOrder();
    const rank = (n) => {
      const i = order ? order.indexOf(n) : -1;
      return i < 0 ? 1e6 : i;
    };
    groups.forEach((g) => { g.score = sugScore(g.name, hour); });
    groups.sort((a, b) => (rank(a.name) - rank(b.name)) || (b.score - a.score) || (b.lastAt - a.lastAt));
    return groups;
  }

  /* 候选词：给「没搜到」用的真实物品名，不再是写死的例子 */
  function sugTagNames(limit) {
    return sugSort(sugGroups()).slice(0, limit || 6).map((g) => g.name);
  }

  function railCardHTML(g) {
    const single = g.places === 1;
    const attrs = single
      ? ' data-peek="' + g.item.id + '" data-owner="' + g.ownerId + '"'
      : ' data-rail-multi="' + esc(g.name) + '"';
    return (
      '<button type="button" class="rail-card"' + attrs + '>' +
        '<div class="rail-img">' +
          itemThumb(g.item, g.ownerPhoto, g.box) +
          (g.qty > 1 ? '<span class="rail-qty">×' + g.qty + '</span>' : '') +
        '</div>' +
        '<div class="rail-name">' + esc(g.name) + '</div>' +
        '<div class="rail-loc">' + esc(single ? fullPathText(g.ownerId) : g.places + ' 个地方') + '</div>' +
      '</button>'
    );
  }

  function railHTML() {
    const groups = sugGroups();
    if (!groups.length) {
      return '<div class="rail-empty">' + icon('box', 26) +
        '<p>还没有物品记录<br>拍照记一样，这里就会按时间给你排出来</p></div>';
    }
    const head = '<div class="rail-head"><h3>猜你要找</h3></div>';
    const cards = sugSort(groups).slice(0, 12).map(railCardHTML).join('');
    return head + '<div class="rail-scroll">' + cards + '</div>';
  }

  /* 单个位置的卡就地预览；散落在多处的去「按物品」结果页 */
  function bindRail(root) {
    bindPeeks(root);
    root.querySelectorAll('[data-rail-multi]').forEach((b) => {
      if (b._railBound) return;
      b._railBound = true;
      b.addEventListener('click', () =>
        navTab('#/search?q=' + encodeURIComponent(b.dataset.railMulti) + '&by=item'));
    });
  }

  function paintRail() {
    const slot = document.querySelector('.rail-slot');
    if (!slot) return;
    slot.innerHTML = railHTML();
    bindRail(slot);
  }

  /* 取「全天各时段」的排序。服务端只在整点后台生成一次，所以这里多数时候是查缓存。
     还没生成时先用本地时段规则顶着，过几分钟再问一次，接上整点算好的结果。 */
  async function refreshRail() {
    const slot = document.querySelector('.rail-slot');
    if (!slot) return;
    const groups = sugGroups();
    const key = groups.map((g) => g.name.toLowerCase()).sort().join('|');
    if (key !== sugState.key) {
      sugState.key = key;
      sugState.plan = null;
      sugState.at = 0;
    }
    if (!groups.length || sugState.pending) return;
    if (sugState.plan && Date.now() - sugState.at < SUG_PLAN_TTL) return;
    if (!sugState.plan && Date.now() - sugState.failedAt < SUG_RETRY) return;
    sugState.pending = true;
    try {
      const ready = await SD.probeAi();
      if (!ready) { sugState.failedAt = Date.now(); return; }
      const res = await fetch('/api/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ names: groups.map((g) => g.name) }),
      });
      if (!res.ok) { sugState.failedAt = Date.now(); return; }
      const j = await res.json();
      if (j && j.ok && j.slots && j.via && j.via !== 'local') {
        sugState.plan = { slots: j.slots, segments: Array.isArray(j.segments) ? j.segments : null };
        sugState.at = Date.now();
        paintRail();
      } else {
        sugState.failedAt = Date.now();   // 还没轮到整点生成，下次再来问
        scheduleHourRecheck();
      }
    } catch (_) {
      sugState.failedAt = Date.now();
    } finally {
      sugState.pending = false;
    }
  }

  /* 物品刚变、服务端还没生成时，等到下一个整点（服务端算完）再问一次，之后就不再轮询 */
  let hourRecheck = null;
  function scheduleHourRecheck() {
    if (hourRecheck) return;
    const now = Date.now();
    const wait = (3600000 - (now % 3600000)) + 60000;
    hourRecheck = setTimeout(() => {
      hourRecheck = null;
      sugState.failedAt = 0;   // 整点刚算过，别被 5 分钟的重试间隔挡住
      refreshRail();
    }, wait);
  }

  function renderSearch(query, mode, filter) {
    const openSet = renderSearch._open || (renderSearch._open = new Set());

    /* 改 hash 但不新增历史（打字/切模式），同时更新导航栈顶 */
    function replaceHash(h) {
      if (curHash() === h) return;
      history.replaceState(null, '', h);
      syncTop(h);
    }

    /* 只计算并返回「结果区」HTML（模式切换 + 列表），不动输入框 */
    function buildBody(q, by, flt) {
      const d = collect(q);
      const spaceList = by === 'space' && flt
        ? d.spaces.filter((g) => g.path[0] && g.path[0].id === flt)
        : d.spaces;
      const itemList = by === 'item' && flt
        ? d.byItem.filter((g) => g.name === flt)
        : d.byItem;

      const seg = '<div class="mode-seg">' +
        '<button data-by="space" class="' + (by === 'space' ? 'on' : '') + '">' + icon('cabinet', 14) + '按空间</button>' +
        '<button data-by="item" class="' + (by === 'item' ? 'on' : '') + '">' + icon('box', 14) + '按物品</button>' +
      '</div>';

      let chips = '';
      if (by === 'space' && d.spaceChips.length > 1) {
        const total = d.spaceChips.reduce((s, x) => s + x.n, 0);
        chips = '<div class="sres-chips">' +
          '<button class="sres-chip' + (flt ? '' : ' on') + '" data-space="">全部<span class="c">' + total + '</span></button>' +
          d.spaceChips.map((s) =>
            '<button class="sres-chip' + (flt === s.id ? ' on' : '') + '" data-space="' + s.id + '">' +
              esc(s.node.name) + '<span class="c">' + s.n + '</span></button>'
          ).join('') + '</div>';
      } else if (by === 'item' && d.byItem.length > 1) {
        chips = '<div class="sres-chips">' +
          '<button class="sres-chip' + (flt ? '' : ' on') + '" data-iname="">全部<span class="c">' + d.byItem.length + '</span></button>' +
          d.byItem.map((g) =>
            '<button class="sres-chip' + (flt === g.name ? ' on' : '') + '" data-iname="' + esc(g.name) + '">' +
              esc(g.name) + '<span class="c">' + g.places.length + '</span></button>'
          ).join('') + '</div>';
      }

      let sum = '';
      if (by === 'space') {
        const places = new Set();
        d.items.forEach((r) => places.add(r.node.id));
        sum = '<div class="sres-sum"><b>' + spaceList.length + ' 个地方</b>' +
          '<span>共 ' + d.items.length + ' 件东西命中「' + esc(q) + '」</span></div>';
      } else {
        const places = new Set();
        d.byItem.forEach((g) => g.places.forEach((p) => places.add(p.node.id)));
        sum = '<div class="sres-sum"><b>' + itemList.length + ' 种东西</b>' +
          '<span>分布在 ' + places.size + ' 个地方，共 ' + d.items.length + ' 件</span></div>';
      }

      let body;
      if (!q) {
        const hist = SD.searchHistory();
        const histHTML = hist.length
          ? '<div class="hist-wrap">' +
              '<div class="hist-head"><h3>最近搜过</h3>' +
                '<button data-hist-clear>清空</button></div>' +
              '<div class="hist-chips">' +
                hist.map((h) => '<button class="hist-chip" data-hist="' + esc(h) + '">' + esc(h) + '</button>').join('') +
              '</div>' +
            '</div>'
          : '';
        body = histHTML + '<div class="rail-slot">' + railHTML() + '</div>';
      } else if (by === 'space' ? !spaceList.length : !itemList.length) {
        const tags = sugTagNames(6).filter((t) => t !== q);
        body = '<div class="no-res">' + icon('search', 32) +
          '<p>没搜到「' + esc(q) + '」' +
          (flt ? '<br>试试取消上方的筛选' : '<br>换个说法，或去空间里翻翻') + '</p>' +
          (tags.length
            ? '<div class="qt-wrap">' +
                tags.map((t) => '<button class="qt" data-tag="' + esc(t) + '">' + esc(t) + '</button>').join('') +
              '</div>'
            : '') +
          '</div>';
      } else {
        const cards = by === 'space'
          ? spaceList.map((g) => spaceCard(g, q)).join('')
          : itemList.map((g) => itemCard(g, q, openSet)).join('');
        body = sum + chips +
          '<div class="sres-list' + (by === 'item' ? ' as-item' : '') + '">' + cards + '</div>' +
          '<div style="height:16px"></div>';
      }
      return { seg: q ? seg : '', body };
    }

    const initialQ = query || '';
    const initialBy = mode === 'item' ? 'item' : 'space';

    const el = screen(
      '<div class="search-top">' +
        pageHeadRowHTML('找东西') +
        '<div class="search-box">' + icon('search', 19) +
          '<input id="q" type="search" placeholder="万物皆可搜，支持拼音首字母" value="' + esc(initialQ) + '" autocomplete="off">' +
          '<button class="clr" data-clr' + (initialQ ? '' : ' hidden') + '>' + icon('close', 14) + '</button>' +
        '</div>' +
        '<div class="seg-slot"></div>' +
      '</div>' +
      '<div class="scroll"><div class="results-slot"></div></div>' +
      tabbar('search')
    );

    const input = el.querySelector('#q');
    const segSlot = el.querySelector('.seg-slot');
    const resultsSlot = el.querySelector('.results-slot');
    const clrBtn = el.querySelector('[data-clr]');

    let curBy = initialBy;
    let curFilter = filter;

    /* 只重绘结果区，输入框保持不动（避免打断输入法） */
    function paint(q, by, flt) {
      const { seg, body } = buildBody(q, by, flt);
      segSlot.innerHTML = seg;
      resultsSlot.innerHTML = body;
      clrBtn.hidden = !q;
      bindResults(q, by, flt);
    }

    function bindResults(q, by, flt) {
      segSlot.querySelectorAll('[data-by]').forEach((b) =>
        b.addEventListener('click', () => {
          curBy = b.dataset.by;
          curFilter = null;
          const v = input.value.trim();
          const h = v ? '#/search?q=' + encodeURIComponent(v) + (curBy === 'item' ? '&by=item' : '') : '#/search';
          replaceHash(h);
          paint(v, curBy, null);
        }));
      resultsSlot.querySelectorAll('[data-tag]').forEach((b) =>
        b.addEventListener('click', () => {
          input.value = b.dataset.tag;
          curFilter = null;
          SD.rememberSearch(b.dataset.tag);
          const h = '#/search?q=' + encodeURIComponent(b.dataset.tag) + (curBy === 'item' ? '&by=item' : '');
          replaceHash(h);
          paint(b.dataset.tag, curBy, null);
        }));
      resultsSlot.querySelectorAll('[data-space]').forEach((b) =>
        b.addEventListener('click', () => {
          const id = b.dataset.space || null;
          curFilter = flt === id ? null : id;
          paint(q, by, curFilter);
        }));
      resultsSlot.querySelectorAll('[data-iname]').forEach((b) =>
        b.addEventListener('click', () => {
          const nm = b.dataset.iname || null;
          curFilter = flt === nm ? null : nm;
          paint(q, by, curFilter);
        }));
      resultsSlot.querySelectorAll('[data-hist]').forEach((b) =>
        b.addEventListener('click', () => {
          const v = b.dataset.hist;
          input.value = v;
          curFilter = null;
          SD.rememberSearch(v);
          replaceHash('#/search?q=' + encodeURIComponent(v) + (curBy === 'item' ? '&by=item' : ''));
          paint(v, curBy, null);
        }));
      resultsSlot.querySelector('[data-hist-clear]')?.addEventListener('click', () => {
        SD.clearSearchHistory();
        paint('', curBy, null);
      });
      /* 点开任何一条结果，当前这个词就算「真搜过」；只挂一次，别随重绘叠加 */
      if (!resultsSlot._histBound) {
        resultsSlot._histBound = true;
        resultsSlot.addEventListener('click', (e) => {
          if (!e.target.closest('a[href]')) return;
          const v = input.value.trim();
          if (v) SD.rememberSearch(v);
        });
      }
      resultsSlot.querySelectorAll('[data-open]').forEach((b) =>
        b.addEventListener('click', () => { openSet.add(b.dataset.open); paint(q, by, flt); }));
      resultsSlot.querySelectorAll('[data-close]').forEach((b) =>
        b.addEventListener('click', () => { openSet.delete(b.dataset.close); paint(q, by, flt); }));
      /* 同名物品卡：点缩略图 → 该名字在所有照片上的标记，可左右翻 */
      resultsSlot.querySelectorAll('[data-marks]').forEach((b) =>
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const pages = marksPagesFor(b.dataset.marks);
          if (!pages.length) return;
          SD.openAnnotate({
            titleHTML: '<span class="an-badge">' + icon('grid', 11) + '物品标注</span>' +
              '<span class="an-name">' + esc(b.dataset.marks) + '</span>',
            sub: icon('pin', 11) + '同名物品 · 共 ' + pages.length + ' 处',
            pages: pages,
            readonly: true,
          });
        }));
      /* 空间卡：点卡身进图片墙；点卡里的某件东西就地预览，不跳转 */
      resultsSlot.querySelectorAll('[data-hits]').forEach((card) =>
        card.addEventListener('click', (e) => {
          if (e.target.closest('[data-peek]')) return;
          go(card.dataset.hits);
        }));
      bindPeeks(resultsSlot);
      if (!q) bindRail(resultsSlot);
    }

    paint(initialQ, initialBy, filter);
    if (!initialQ) refreshRail();

    /* 输入：防抖后只重绘结果，不重建输入框；输入法组合期间跳过 */
    let timer = null;
    let histTimer = null;
    let composing = false;
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', () => {
      composing = false;
      clearTimeout(timer);
      timer = setTimeout(applyInput, 60);
    });
    function applyInput() {
      if (composing) return;
      const v = input.value.trim();
      curFilter = null;
      const h = v ? '#/search?q=' + encodeURIComponent(v) + (curBy === 'item' ? '&by=item' : '') : '#/search';
      replaceHash(h);
      paint(v, curBy, null);
      if (!v) refreshRail();
    }
    input.addEventListener('input', () => {
      if (composing) return;
      clearTimeout(timer);
      timer = setTimeout(applyInput, 180);
      /* 停手 1.2 秒还没走开，就当作「这次搜的就是它」记进历史 */
      clearTimeout(histTimer);
      histTimer = setTimeout(() => {
        const v = input.value.trim();
        if (v) SD.rememberSearch(v);
      }, 1200);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const v = input.value.trim();
        if (v) SD.rememberSearch(v);
        input.blur();
      }
    });

    clrBtn.addEventListener('click', () => {
      input.value = '';
      curFilter = null;
      replaceHash('#/search');
      paint('', curBy, null);
      refreshRail();
      input.focus();
    });
    bindBackChip(el);
    bindTab(el);
    if (!initialQ) setTimeout(() => input.focus(), 220);
  }

  /* =========================================================
   * 某个地方里的命中 → 图片墙
   * =======================================================*/
  function renderHits(nodeId, q) {
    const node = SD.get(nodeId);
    if (!node) { go('#/search'); return; }
    const path = SD.path(nodeId);
    const ancestors = path.slice(0, -1);

    const raw = SD.search(q || '');
    let hits = raw.filter((r) => r.kind === 'item' && r.node.id === nodeId).map((r) => r.item);

    const seen = new Set();
    hits = hits.filter((it) => (seen.has(it.id) ? false : (seen.add(it.id), true)));

    const selfHit = raw.some((r) => r.kind === 'node' && r.node.id === nodeId);

    const cards = hits.map((it) => {
      const marks = SD.marksOf(node, it);
      const boxed = marks.length > 0;
      const thumb = boxed
        ? cropImg(marks[0].photo, marks[0].box, 'hit-crop')
        : (it.photo ? '<img src="' + it.photo + '" alt="">' : textTile(it.name));
      return (
        '<button class="hit-card' + (boxed ? ' has-mark' : '') + '" data-item="' + it.id + '" data-owner="' + nodeId + '"' + (boxed ? ' data-boxed' : '') + '>' +
          '<div class="hit-img">' + thumb +
            '<div class="grad"></div>' +
            (boxed ? '<span class="mark-badge">' + icon('pin', 11) + (marks.length > 1 ? marks.length + ' 处' : '定位') + '</span>' : '') +
            (it.qty > 1 ? '<span class="qty">×' + it.qty + '</span>' : '') +
            '<span class="nm">' + SD.highlight(it.name, q) + '</span>' +
          '</div>' +
          '<div class="hit-note">' + (it.note ? esc(it.note) : '没有备注') + '</div>' +
        '</button>'
      );
    }).join('');

    const empty = '<div class="hit-empty">' + icon('box', 34) +
      '<p>' + (selfHit
        ? '「' + esc(q) + '」命中的是这个' + TYPE[node.type].label + '本身<br>里面的东西还没单独记'
        : '这里没有单独命中的物品<br>点右上角进去看全部') + '</p></div>';

    const el = screen(
      '<div class="hit-head">' +
        '<div class="hit-top">' +
          '<button class="hit-back" data-back aria-label="返回搜索结果">' + icon('back', 18) + '</button>' +
          '<div class="hit-title">' +
            '<h2>' + esc(node.name) + '</h2>' +
            (ancestors.length
              ? '<div class="pth">' + icon('pin', 11) + esc(ancestors.map((p) => p.name).join(' › ')) + '</div>'
              : '') +
          '</div>' +
          '<a class="hit-count" href="#/space/' + nodeId + '">全部' + SD.countItems(nodeId) + '件</a>' +
        '</div>' +
        (q ? '<div class="hit-qbar">' + icon('search', 13) +
          '<span>「<b>' + esc(q) + '</b>」找到 <b>' + hits.length + '</b> 件</span>' +
          '<button class="clr" data-clr aria-label="回到搜索">' + icon('close', 13) + '</button></div>' : '') +
      '</div>' +
      '<div class="scroll">' +
        (hits.length
          ? '<div class="hit-grid">' + cards + '</div><div style="height:16px"></div>'
          : empty) +
      '</div>' +
      tabbar('search')
    );

    el.querySelector('[data-back]').addEventListener('click', () =>
      back(q ? '#/search?q=' + encodeURIComponent(q) : '#/search'));
    el.querySelector('[data-clr]')?.addEventListener('click', () => navTab('#/search'));
    el.querySelectorAll('[data-item]').forEach((c) => {
      c.addEventListener('click', () => {
        if (c.dataset.boxed) openItemPeek(nodeId, c.dataset.item);
        else actions.editItem(nodeId, c.dataset.item);
      });
    });
    bindTab(el);
  }

  /* =========================================================
   * 最近
   * =======================================================*/
  function renderRecent() {
    const rows = SD.all()
      .flatMap((n) => (n.items || []).map((it) => ({ it, n })))
      .sort((a, b) => (b.it.createdAt || 0) - (a.it.createdAt || 0))
      .slice(0, 30);

    const list = rows.length
      ? rows.map(({ it, n }) =>
          '<a class="rrow" href="#/space/' + n.id + '?flash=' + it.id + '">' +
            '<div class="ph-r">' + itemThumb(it, (SD.markOf(n, it) || {}).photo || '') + '</div>' +
            '<div class="txt">' +
              '<h4>' + esc(it.name) + '</h4>' +
              '<div class="loc">' + icon('pin', 12) + '<span>' + esc(SD.pathText(n.id)) + '</span></div>' +
            '</div>' +
            '<span style="font-size:10.5px;color:#918a81;flex:none">' + SD.dateText(it.createdAt) + '</span>' +
          '</a>'
        ).join('')
      : '<div class="no-res">' + icon('spark', 30) + '<p>还没有记录<br>拍张照片开始吧</p></div>';

    const el = screen(
      '<div class="search-top" style="padding-bottom:8px">' +
        pageHeadRowHTML('最近记的', '按时间倒序，方便回想刚放哪了') +
      '</div>' +
      '<div class="scroll"><div class="rlist">' + list + '</div></div>' +
      tabbar('recent')
    );
    bindBackChip(el);
    bindTab(el);
  }

  /* =========================================================
   * 临期（保质期提醒）
   * =======================================================*/
  function renderExpiring(query) {
    const f = (query && query.f) || 'all';
    const list = SD.expiringList(30);
    const over = list.filter((e) => e.days < 0);
    const soon = list.filter((e) => e.days >= 0);

    const row = ({ item, node, days }) =>
      '<a class="exp-row" href="#/space/' + node.id + '?flash=' + item.id + '">' +
        '<div class="txt">' +
          '<h4>' + esc(item.name) + '<span class="q">×' + (item.qty || 1) + '</span></h4>' +
          '<div class="loc">' + icon('pin', 12) + '<span>' + esc(SD.pathText(node.id)) + '</span></div>' +
        '</div>' +
        '<span class="exp-when' + (days < 0 ? ' is-over' : (days <= 7 ? ' is-soon' : '')) + '">' +
          esc(SD.expireText(days)) + '</span>' +
      '</a>';

    const sect = (title, arr) => arr.length
      ? '<div class="exp-sect"><div class="exp-sect-h">' + title + '<span>' + arr.length + ' 件</span></div>' +
          arr.map(row).join('') + '</div>'
      : '';

    const seg = '<div class="mode-seg">' +
      '<button data-f="all" class="' + (f === 'all' ? 'on' : '') + '">全部 ' + list.length + '</button>' +
      '<button data-f="over" class="' + (f === 'over' ? 'on' : '') + '">已过期 ' + over.length + '</button>' +
      '<button data-f="soon" class="' + (f === 'soon' ? 'on' : '') + '">临期 ' + soon.length + '</button>' +
    '</div>';

    let body;
    if (!list.length) {
      body = '<div class="no-res">' + icon('clock', 30) + '<p>没有临期的东西<br>记物品时点个到期日，就会出现在这里</p></div>';
    } else {
      body =
        (f !== 'soon' ? sect('已过期', over) : '') +
        (f !== 'over' ? sect('30 天内到期', soon) : '');
      if (!body) {
        body = '<div class="no-res">' + icon('clock', 26) + '<p>' +
          (f === 'over' ? '没有已过期的东西' : '30 天内没有要到期的') + '</p></div>';
      }
    }

    const sub = f === 'over' ? '已经过期的' : (f === 'soon' ? '30 天内到期的' : '已过期和 30 天内到期的东西');
    const shown = f === 'over' ? over.length : (f === 'soon' ? soon.length : list.length);
    const el = screen(
      '<div class="topbar">' +
        '<button class="tb-btn" data-back aria-label="返回">' + icon('back', 19) + '</button>' +
        '<div class="tb-title">临期提醒</div>' +
        '<span class="tb-btn" style="visibility:hidden">' + icon('back', 19) + '</span>' +
      '</div>' +
      '<div class="scroll">' +
        '<p class="todos-intro">' + esc(sub) + '，共 ' + shown + ' 件。</p>' +
        '<div class="exp-seg">' + seg + '</div>' +
        '<div class="exp-list">' + body + '</div>' +
      '</div>' +
      tabbar('')
    );
    el.querySelector('[data-back]').addEventListener('click', () => {
      /* 直接回上一级：把历史里更早的本页筛选记录清掉（当前这条留着，交给 back 弹） */
      while (navStack.length > 1 && /^#\/expiring/.test(navStack[navStack.length - 2])) {
        navStack.splice(navStack.length - 2, 1);
      }
      back('#/');
    });
    el.querySelectorAll('[data-f]').forEach((b) =>
      b.addEventListener('click', () => {
        const v = b.dataset.f;
        const h = '#/expiring' + (v === 'all' ? '' : '?f=' + v);
        if (curHash() === h) return;
        /* 同一页里切筛选只替换当前历史，别让「返回」退回上一个筛选 */
        history.replaceState(null, '', h);
        syncTop(h);
        renderExpiring({ f: v });
      }));
    bindBackChip(el);
    bindTab(el);
  }

  /* =========================================================
   * 待办（快捷创建后待补全的单元）
   * =======================================================*/
  function aiBadge(n) {
    if (n.aiState === 'pending') return '<span class="todo-badge pending">识别中…</span>';
    if (n.aiState === 'error') return '<span class="todo-badge err">识别失败 · 可重试</span>';
    if (n.aiState === 'off') return '<span class="todo-badge err">识别中断 · 可重试</span>';
    const c = (n.aiItems || []).length;
    return c ? '<span class="todo-badge ok">' + c + ' 样待确认</span>' : '<span class="todo-badge err">没识别出 · 可重试</span>';
  }
  /* 识别失败 / 中断 / 没识别出东西，都允许原地重试 */
  const canRetry = (n) => n.aiState !== 'pending' && !(n.aiItems || []).length;

  function renderTodos() {
    const list = SD.todos();
    const rows = list.length
      ? '<div class="ulist">' +
          list.map((n) =>
            '<div class="todo-item">' +
              '<button class="todo-main" data-todo="' + n.id + '">' +
                '<div class="ph-box">' +
                  (n.photo ? '<img src="' + n.photo + '" alt="">' : icon(TYPE[n.type].icon, 22)) +
                  '<span class="badge">' + icon(TYPE[n.type].icon, 11) + '</span>' +
                '</div>' +
                '<div class="txt">' +
                  '<h4>' + esc(n.name) + '<span class="ty">' + TYPE[n.type].label + '</span></h4>' +
                  '<p>' + esc(SD.pathText(n.id)) + '</p>' +
                  '<div class="mini-meta">' + aiBadge(n) + '</div>' +
                '</div>' +
              '</button>' +
              (canRetry(n)
                ? '<button class="todo-retry" data-retry="' + n.id + '">' + icon('spark', 15) + '重新识别</button>'
                : '<span class="arrow">' + icon('chevron', 18) + '</span>') +
            '</div>').join('') +
        '</div>'
      : '<div class="no-res" style="padding:56px 24px">' + icon('spark', 32) +
          '<p>没有待办的单元<br>拍照后选个位置，就会出现在这里</p></div>';

    const el = screen(
      '<div class="topbar">' +
        '<button class="tb-btn" data-back>' + icon('back', 19) + '</button>' +
        '<div class="tb-title">待办</div>' +
        '<span class="tb-btn" style="visibility:hidden">' + icon('back', 19) + '</span>' +
      '</div>' +
      '<div class="scroll">' +
        '<p class="todos-intro">' +
          '拍照后先建好单元，AI 在后台识别物品。点进去补个名字、勾选要留下的东西就完成了。</p>' +
        rows +
        '<div style="height:14px"></div>' +
      '</div>' +
      tabbar('')
    );
    el.querySelector('[data-back]').addEventListener('click', () => back('#/'));
    el.querySelectorAll('[data-todo]').forEach((b) =>
      b.addEventListener('click', () => actions.completeDraft(b.dataset.todo)));
    el.querySelectorAll('[data-retry]').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!SD.retryDraftAi(b.dataset.retry)) return;
        /* 原地更新这一行，避免整页重绘让其它行的点击失效 */
        const row = b.closest('.todo-item');
        const meta = row && row.querySelector('.mini-meta');
        if (meta) meta.innerHTML = '<span class="todo-badge pending">识别中…</span>';
        b.remove();
        UI.toast('正在重新识别…');
      }));
  }

  /* =========================================================
   * 我的
   * =======================================================*/
  function fmtBuiltAt(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
      ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* 把版本信息画到「我的」页底部那行；v 不传就现取一次 */
  function renderVersionLine(v) {
    const box = document.querySelector('[data-ver]');
    if (!box) return;
    const stale = !!v && v.build !== pageBuild;
    let text, key;
    if (!v) {
      const off = navigator.onLine === false;
      text = off ? '储物目录 · 离线中' : '储物目录 · 版本信息暂不可用';
      key = 'na|' + (off ? 'off' : 'on');
    } else {
      const label = 'v' + (v.version || v.build.slice(0, 7));
      const when = fmtBuiltAt(v.builtAt);
      text = ['储物目录 ' + label].concat(when ? ['构建于 ' + when] : []).join(' · ');
      key = text + (stale ? '|u' : '|c');
    }
    /* 内容没变就跳过，轮询每分钟跑一次，别无谓重绘 */
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    const line = document.createElement('span');
    line.className = 'ver-text';
    line.textContent = text;
    box.innerHTML = '';
    box.appendChild(line);
    /* 有新版给「更新到」，否则给「检查更新」——整行也可点 */
    const btn = document.createElement('button');
    if (stale) {
      btn.className = 'ver-upd';
      btn.innerHTML = icon('spark', 14) + '更新到 v' + (v.version || v.build.slice(0, 7));
      btn.addEventListener('click', () => applyUpdate(v.build));
    } else {
      btn.className = 'ver-check';
      btn.innerHTML = icon('refresh', 13) + '检查更新';
    }
    box.appendChild(btn);
  }

  async function fillVersion(root) {
    const box = (root || document).querySelector('[data-ver]');
    if (!box) return;
    const v = await getVersion();
    if (!v) { renderVersionLine(null); return; }
    if (pageBuild === null) pageBuild = v.build;
    renderVersionLine(v);
  }

  /* 点版本行：现查一次服务端，有新版直接弹更新弹窗 */
  let checkingUpdate = false;
  async function checkUpdateNow() {
    if (checkingUpdate || document.querySelector('.sd-backdrop')) return;
    checkingUpdate = true;
    const v = await getVersion();
    checkingUpdate = false;
    if (!v) {
      /* 失败用气泡就行，别弹整块弹层打断操作 */
      renderVersionLine(null);
      UI.toast(navigator.onLine === false ? '离线中，联网后再检查更新' : '连不上服务器，稍后再试', 2600);
      return;
    }
    if (pageBuild === null) pageBuild = v.build;
    renderVersionLine(v);
    if (v.build !== pageBuild) { promptUpdate(v); return; }
    /* 已是最新：气泡提示，3 秒自己消失，不打断操作 */
    const label = v.version ? 'v' + v.version : v.build.slice(0, 7);
    UI.toast('已是最新版本 · ' + label, 3000);
  }

  /* ---------- 备份小工具 ---------- */
  const LAST_BACKUP_KEY = 'sd_last_backup_v1';
  function stampName() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  function markBackup() {
    try { localStorage.setItem(LAST_BACKUP_KEY, String(Date.now())); } catch (e) { /* 隐私模式忽略 */ }
  }
  function lastBackupText() {
    let t = 0;
    try { t = parseInt(localStorage.getItem(LAST_BACKUP_KEY), 10) || 0; } catch (e) { t = 0; }
    if (!t) return '建议定期导出一份';
    const d = Math.floor((Date.now() - t) / 86400000);
    return d <= 0 ? '上次导出：今天' : '上次导出：' + d + ' 天前';
  }
  function downloadFile(name, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function renderMe() {
    const st = SD.stats();
    const el = screen(
      '<div class="search-top" style="padding-bottom:8px">' +
        pageHeadRowHTML('我的') +
      '</div>' +
      '<div class="scroll">' +
        '<div class="metrics" style="padding-top:6px">' +
          '<div class="metric"><b>' + st.spaces + '</b><small>空间</small></div>' +
          '<div class="metric"><b>' + st.units + '</b><small>分区</small></div>' +
          '<div class="metric"><b>' + st.items + '</b><small>物品</small></div>' +
        '</div>' +
        '<div class="ulist" style="margin-top:18px">' +
          '<button class="uitem uitem-btn" data-rooms>' +
            '<div class="ph-box">' + icon('grid', 22) + '</div>' +
            '<div class="txt"><h4>房间管理' + (SD.rooms().length ? ' · ' + SD.rooms().length : '') + '</h4><p>把储物空间分到客厅、卧室等房间</p></div>' +
            '<span class="arrow">' + icon('chevron', 17) + '</span>' +
          '</button>' +
          '<button class="uitem uitem-btn" data-reset>' +
            '<div class="ph-box">' + icon('trash', 21) + '</div>' +
            '<div class="txt"><h4>清空所有数据</h4><p>删除全部空间和记录，无法恢复</p></div>' +
            '<span class="arrow">' + icon('chevron', 17) + '</span>' +
          '</button>' +
        '</div>' +
        '<div class="sect-head" style="margin-top:18px"><h3>备份与恢复</h3><span>' + lastBackupText() + '</span></div>' +
        '<div class="ulist" style="margin-top:2px">' +
          '<button class="uitem uitem-btn" data-export>' +
            '<div class="ph-box">' + icon('box', 21) + '</div>' +
            '<div class="txt"><h4>导出备份</h4><p>全部空间、物品和照片，一个 JSON 文件</p></div>' +
            '<span class="arrow">' + icon('chevron', 17) + '</span>' +
          '</button>' +
          '<button class="uitem uitem-btn" data-csv>' +
            '<div class="ph-box">' + icon('list', 21) + '</div>' +
            '<div class="txt"><h4>导出清单（CSV）</h4><p>摊平成表格，不含照片，可用 Excel 打开</p></div>' +
            '<span class="arrow">' + icon('chevron', 17) + '</span>' +
          '</button>' +
          '<button class="uitem uitem-btn" data-import>' +
            '<div class="ph-box">' + icon('refresh', 21) + '</div>' +
            '<div class="txt"><h4>从备份恢复</h4><p>选一个备份文件，覆盖当前数据</p></div>' +
            '<span class="arrow">' + icon('chevron', 17) + '</span>' +
          '</button>' +
        '</div>' +
        '<input type="file" accept="application/json,.json" data-file hidden>' +
        '<div class="ver-line" data-ver>正在获取版本信息…</div>' +
      '</div>' +
      tabbar('me')
    );
    el.querySelector('[data-rooms]').addEventListener('click', () => actions.manageRooms(() => renderMe()));
    fillVersion(el);
    const verBox = el.querySelector('[data-ver]');
    verBox.addEventListener('click', (e) => {
      /* 「更新到」按钮自己处理，别重复弹 */
      if (e.target.closest('.ver-upd')) return;
      checkUpdateNow();
    });
    el.querySelector('[data-reset]').addEventListener('click', async () => {
      const ok = await UI.confirm({ title: '清空所有数据', message: '全部空间、分区和物品都会被删除，无法恢复。', okText: '清空', danger: true });
      if (ok) { await SD.reset(); UI.toast('已清空'); navTab('#/'); renderHome(); }
    });

    const fileInput = el.querySelector('[data-file]');
    const backupStamp = el.querySelector('.sect-head span');
    const refreshBackupStamp = () => { if (backupStamp) backupStamp.textContent = lastBackupText(); };
    el.querySelector('[data-export]').addEventListener('click', () => {
      downloadFile('储物目录-备份-' + stampName() + '.json',
        JSON.stringify(SD.exportPayload(), null, 1), 'application/json');
      markBackup();
      refreshBackupStamp();
      UI.toast('备份已导出');
    });
    el.querySelector('[data-csv]').addEventListener('click', () => {
      downloadFile('储物目录-清单-' + stampName() + '.csv', SD.exportCSV(), 'text/csv;charset=utf-8');
      UI.toast('清单已导出');
    });
    el.querySelector('[data-import]').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!f) return;
      let payload;
      try { payload = JSON.parse(await f.text()); } catch (e) { UI.toast('这个文件不是有效的备份'); return; }
      const src = payload && payload.state ? payload.state : payload;
      if (!src || !Array.isArray(src.nodes)) { UI.toast('备份里没有可用的数据'); return; }
      const cnt = src.nodes.reduce((s, n) => s + ((n.items || []).length), 0);
      const ok = await UI.confirm({
        title: '从备份恢复',
        message: '会用备份里的 ' + src.nodes.length + ' 个单元 / ' + cnt + ' 件物品覆盖当前数据。当前的会先自动下载一份，别担心。',
        okText: '覆盖恢复', danger: true,
      });
      if (!ok) return;
      downloadFile('储物目录-覆盖前-' + stampName() + '.json',
        JSON.stringify(SD.exportPayload(), null, 1), 'application/json');
      if (!SD.restore(payload)) { UI.toast('恢复失败：数据格式不对'); return; }
      markBackup();
      refreshBackupStamp();
      UI.toast('已恢复 ' + src.nodes.length + ' 个单元');
      navTab('#/');
    });
    bindBackChip(el);
    bindTab(el);
  }

  /* =========================================================
   * 路由 + 导航栈
   * 返回按「进入顺序」而不是「树层级」：
   *   搜索 → 图片墙 → 深层空间 → 返回 会回到图片墙，而不是父空间。
   * =======================================================*/
  const navStack = [];        // 访问过的 hash，栈顶是当前页
  let suppressPush = false;   // 本次 route 不要入栈（back/navTab 已自行维护栈）

  const curHash = () => location.hash || '#/';

  /* 快捷返回：只在「刚从多级单元里出来」的那一屏出现，换到别的页就作废。
     顶层空间（柜子2 这种）不算多级，不提供入口，避免胶囊常驻。 */
  let lastSpace = null;   // { id, hash, showOn }：showOn = 允许显示胶囊的那一屏
  let prevHash = '';

  function rememberSpace(id, hash) {
    if (!id || !SD.get(id)) { lastSpace = null; return; }
    /* 只有「空间 › 层 › 抽屉」这种多级单元才值得快捷返回 */
    if (SD.path(id).length < 2) { lastSpace = null; return; }
    lastSpace = { id: id, hash: hash || '#/space/' + id, showOn: '' };
  }

  function lastSpaceNode() {
    return lastSpace ? SD.get(lastSpace.id) : null;
  }

  const baseHash = (h) => String(h || '').split('?')[0];

  /* iOS 式「‹ 返回 柜子1」胶囊；只在指定的那一屏显示 */
  function backChipHTML() {
    const n = lastSpaceNode();
    if (!n || !lastSpace.showOn) return '';
    if (baseHash(lastSpace.showOn) !== baseHash(curHash())) return '';
    return '<button class="back-chip" data-back-space aria-label="返回' + esc(n.name) + '">' +
      icon('back', 15) + '<span>返回 ' + esc(n.name) + '</span></button>';
  }

  /* 顶层页页头：来处胶囊单独一行放在标题上方，像 iOS 跨 App 的返回 */
  function pageHeadHTML(title, sub) {
    const chip = backChipHTML();
    return (chip ? '<div class="back-row">' + chip + '</div>' : '') +
      '<h2>' + esc(title) + '</h2>' +
      (sub ? '<p class="page-sub">' + sub + '</p>' : '');
  }

  /* 顶层页页头 + 右上角状态区（四个主页面统一用） */
  function pageHeadRowHTML(title, sub) {
    return '<div class="page-head-row">' +
      '<div class="page-head-main">' + pageHeadHTML(title, sub) + '</div>' +
      heroStatusHTML() +
    '</div>';
  }

  function bindBackChip(el) {
    el.querySelector('[data-back-space]')?.addEventListener('click', () => {
      const h = lastSpace && lastSpace.hash;
      if (!h) return;
      navStack.length = 0;
      navStack.push(h);
      suppressPush = true;
      if (curHash() === h) route(); else location.hash = h;
    });
  }

  function pushNav(h) {
    if (navStack[navStack.length - 1] !== h) navStack.push(h);
  }
  /* 搜索框打字用 replaceState 改 hash，不入栈，但要让栈顶跟着更新 */
  function syncTop(h) {
    if (navStack.length) navStack[navStack.length - 1] = h;
    else navStack.push(h);
  }

  /* 返回上一屏；无历史时退回 fallback（通常是父空间或首页） */
  function back(fallback) {
    if (navStack.length > 1) {
      navStack.pop();
      const target = navStack[navStack.length - 1];
      suppressPush = true;
      if (curHash() === target) route(); else location.hash = target;
    } else {
      const f = fallback || '#/';
      navStack.length = 0;
      navStack.push(f);
      suppressPush = true;
      if (curHash() === f) route(); else location.hash = f;
    }
  }

  /* 底部 Tab：切到顶层页，重置该段历史 */
  function navTab(hash) {
    navStack.length = 0;
    navStack.push(hash);
    suppressPush = true;
    if (curHash() === hash) route(); else location.hash = hash;
  }

  function route() {
    const h = curHash();
    if (suppressPush) suppressPush = false;
    else pushNav(h);

    const { seg, query } = SD.parseHash();
    const isUnit = seg[0] === 'space' || seg[0] === 'spaceitems';
    const fromUnit = /^#\/(space|spaceitems)\//.test(baseHash(prevHash));
    const changed = h !== prevHash;

    if (isUnit && seg[1]) {
      rememberSpace(seg[1], baseHash(h) + (query.flash ? '?flash=' + query.flash : ''));
    } else if (lastSpace && changed) {
      /* 只有「这一屏是刚从多级单元跳过来的」才给快捷返回，再换一屏就作废。
         数据变化触发的重渲染（h 没变）不清掉它。 */
      lastSpace.showOn = fromUnit ? h : '';
    }
    prevHash = h;

    if (seg[0] === 'space' && seg[1]) renderSpace(seg[1], query.flash);
    else if (seg[0] === 'spaceitems' && seg[1]) renderSpaceItems(seg[1]);
    else if (seg[0] === 'todos') renderTodos();
    else if (seg[0] === 'expiring') renderExpiring(query);
    else if (seg[0] === 'hits' && seg[1]) renderHits(seg[1], query.q || '');
    else if (seg[0] === 'search') renderSearch(query.q || '', query.by || 'space', null);
    else if (seg[0] === 'recent') renderRecent();
    else if (seg[0] === 'me') renderMe();
    else renderHome();
    const s = page.querySelector('.scroll');
    if (s) s.scrollTop = 0;
  }

  window.addEventListener('hashchange', route);
  document.addEventListener('sd:change', () => {
    const { seg } = SD.parseHash();
    /* 正在搜索框里打字时不要重渲染，否则输入会跳 */
    const typing = document.activeElement && document.activeElement.id === 'q';
    if (typing) return;
    const y = page.querySelector('.scroll')?.scrollTop || 0;
    route();
    const s = page.querySelector('.scroll');
    if (s) s.scrollTop = y;
  });

  /* 版本：页面加载时的 build 作为基准，之后服务端变了就是新版本 */
  let pageBuild = null;

  async function getVersion() {
    try {
      const r = await fetch('/api/version', { cache: 'no-store' });
      if (!r.ok) return null;
      const j = await r.json();
      if (!j || !j.build) return null;
      return {
        version: String(j.version || ''),
        build: String(j.build),
        builtAt: Number(j.builtAt) || 0,
      };
    } catch (_) {
      return null;
    }
  }

  function applyUpdate(build) {
    /* 带参数重载，连 index.html 也绕开缓存 */
    const u = new URL(location.href);
    u.searchParams.set('v', build);
    location.replace(u.toString());
  }

  function promptUpdate(v) {
    const label = v.version ? 'v' + v.version : '新版本';
    UI.sheet({
      title: '版本已更新',
      body: '<p class="sd-confirm-text">已发布 ' + esc(label) + '，重新加载即可用上最新功能。当前页面不会丢失数据。</p>',
      foot:
        '<button class="sd-btn" data-later>稍后</button>' +
        '<button class="sd-btn sd-btn-primary" data-now>立即更新</button>',
      onMount(root, close) {
        root.querySelector('[data-now]').addEventListener('click', () => applyUpdate(v.build));
        root.querySelector('[data-later]').addEventListener('click', close);
      },
    });
  }

  /* 版本检查：页面常驻不刷新（加到主屏幕最常见）时，发现服务端已更新就提示重载。 */
  function startVersionWatch() {
    let snoozeUntil = 0;
    let shown = false;

    /* 「立即更新」会带 ?v= 重载以绕开缓存，加载后清掉，别留在地址栏 */
    const cur = new URL(location.href);
    if (cur.searchParams.has('v')) {
      cur.searchParams.delete('v');
      history.replaceState(history.state, '', cur.pathname + cur.search + cur.hash);
    }

    async function check() {
      if (document.visibilityState === 'hidden') return;
      const v = await getVersion();
      if (!v) return;
      /* 「我的」页开着时，这行跟着服务端走，不刷新也能看到最新版本号 */
      if (document.querySelector('[data-ver]')) renderVersionLine(v);
      if (shown || Date.now() < snoozeUntil) return;
      /* 有弹层开着时别打断用户操作，下一轮再说 */
      if (document.querySelector('.sd-backdrop')) return;
      if (pageBuild === null) { pageBuild = v.build; return; }
      if (v.build === pageBuild) return;
      shown = true;
      promptUpdate(v);
    }

    setInterval(check, 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    window.addEventListener('online', check);
    check();
  }

  /* 离线提示：并进各页右上角状态区，不再单独浮一条 */
  function syncOfflinePill() {
    const off = navigator.onLine === false;
    document.querySelectorAll('.page-head-row, .hero-head').forEach((row) => {
      let group = row.querySelector('.hero-status');
      if (!group) {
        if (!off) return;
        group = document.createElement('div');
        group.className = 'hero-status';
        row.appendChild(group);
      }
      const old = group.querySelector('.hero-stat.is-offline');
      if (off && !old) {
        const el = document.createElement('span');
        el.className = 'hero-stat is-offline';
        el.setAttribute('aria-label', '离线中');
        el.innerHTML = icon('wifiOff', 13) + '<b>离线</b>';
        group.insertBefore(el, group.firstChild);
      } else if (!off && old) {
        old.remove();
      }
      if (!group.children.length) group.remove();
    });
  }
  window.addEventListener('online', syncOfflinePill);
  window.addEventListener('offline', syncOfflinePill);
  syncOfflinePill();

  SD.init().then(() => {
    document.documentElement.classList.add('sd-framed');
    route();
    SD.resumeDraftJobs();
    startVersionWatch();
  });
})();
