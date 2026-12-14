#!/usr/bin/env python3
"""批量补识别：扫描所有用户状态里「有照片但还没拆成物品」的记录，
每天处理限额个，把识别出的物品逐个拆成独立物品（名称 + 坐标 + 所属单元照片），
而不是塞进备注。这样搜索能直接搜到，点开还能在单元照片上定位。

识图走 app.py 的供应商兜底链（商汤 → 智谱 → Cloudflare），凭证同 app.py。

用法：
  SENSENOVA_KEY=xxx python3 batch_recognize.py [每天最多处理数=20]

物品字段约定：
  photo 有值 且 note 不含「[已识别]」→ 视为待识别
识别成功后：
  1. 原记录视为「照片所属单元的照片」：把每个识别结果拆成 items 里的一条新物品，
     名称 + box 坐标；若原记录自己也是物品，则它的名字保留，坐标补到它身上。
  2. 原物品 note 打上「[已识别]」标记，避免重复处理。
"""
import json
import os
import sys
import time
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import app as _app  # 复用 app.py 的识图兜底链，避免两套逻辑漂移

DATA_DIR = Path(os.environ.get("DATA_DIR", "/var/lib/storage-directory"))
USERS_DIR = DATA_DIR / "users"
LIMIT = int(sys.argv[1]) if len(sys.argv) > 1 else 20
MARK = "[已识别]"


def recognize(image):
    """返回 [{name, box}]，box 为归一化坐标或 None。"""
    out = []
    for it in _app.recognize(image)[:10]:
        name = (it.get("name") or "").strip()
        if name:
            out.append({"name": name, "box": it.get("box") or None})
    return out


def _new_item(name, box):
    return {
        "id": "it_" + uuid.uuid4().hex[:12],
        "name": name,
        "qty": 1,
        "note": "",
        "photo": "",
        "box": box,
        "createdAt": int(time.time() * 1000),
    }


def split_into_items(node, rec, found, use_box):
    """把识别结果拆成 node.items 里的独立物品；rec 是这张照片原本所属的记录。

    box 坐标是相对 rec.photo 的。只有当这张照片同时就是单元照片时，
    坐标才能用于前端在单元照片上裁剪/定位，否则丢弃坐标（宁缺勿错）。
    """
    node.setdefault("items", [])
    by_name = {}
    for it in node["items"]:
        key = (it.get("name") or "").strip().lower()
        if key:
            by_name.setdefault(key, it)
    added = 0
    for f in found:
        key = f["name"].lower()
        box = f["box"] if use_box else None
        exist = by_name.get(key)
        if exist:
            if box and not exist.get("box"):
                exist["box"] = box
            continue
        item = _new_item(f["name"], box)
        node["items"].append(item)
        by_name[key] = item
        added += 1
    return added


def main():
    if not _app.ai_enabled():
        print("未配置任何识图供应商，退出")
        return
    done = 0
    for path in sorted(USERS_DIR.glob("*.json")):
        if done >= LIMIT:
            break
        try:
            with path.open(encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            continue
        state = data.get("state")
        if not isinstance(state, dict) or not isinstance(state.get("nodes"), list):
            continue
        changed = False
        for node in state["nodes"]:
            for it in (node.get("items") or []):
                if done >= LIMIT:
                    break
                photo = it.get("photo", "")
                note = it.get("note", "") or ""
                if not photo or MARK in note or len(photo) < 100:
                    continue
                try:
                    found = recognize(photo)
                except Exception as e:
                    print("识别失败", it.get("name"), repr(e))
                    continue
                # 照片是这张物品图，识别出的东西都属于同一储物单元
                if found:
                    use_box = bool(node.get("photo")) and node.get("photo") == photo
                    added = split_into_items(node, it, found, use_box)
                    names = "、".join(x["name"] for x in found)
                    it["note"] = (MARK + " " + names + ("；" + note if note else ""))
                    print(f"已拆分: {it.get('name')} -> {names}（新增 {added} 件）")
                else:
                    it["note"] = MARK + ("（未识别出）" + ("；" + note if note else ""))
                    print(f"未识别出: {it.get('name')}")
                changed = True
                done += 1
                time.sleep(0.5)
        if changed:
            data["updatedAt"] = int(time.time() * 1000)
            tmp = path.with_suffix(".json.tmp")
            with tmp.open("w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
            os.replace(tmp, path)
    print(f"本次共处理 {done} 件，上限 {LIMIT}")


if __name__ == "__main__":
    main()
