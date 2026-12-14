#!/usr/bin/env python3
"""储物目录 · 轻量云端状态后端（Python 标准库，零依赖）

环境变量：
  DATA_DIR      数据目录，默认 ./.local-data
  PORT          监听端口，默认 8899
  BIND          监听地址，默认 127.0.0.1
  SD_DEV_AUTH   设为 1 时允许 X-Dev-User 头，方便本地开发
  AUTH_HEADER   身份请求头名，默认 X-Forwarded-User
  MAX_BODY      请求体上限字节数，默认 52428800 (50MB)
  CF_AI_TOKEN   Cloudflare Workers AI 的 API Token（启用 AI 识图）
  CF_ACCOUNT_ID Cloudflare Account ID（启用 AI 识图）
  CF_AI_MODEL   Workers AI 模型，默认 @cf/mistralai/mistral-small-3.1-24b-instruct

  SENSENOVA_KEY     商汤 SenseNova 的 Key（首选识图供应商）
  SENSENOVA_BASE    默认 https://token.sensenova.cn/v1
  SENSENOVA_MODELS  逗号分隔，默认 sensenova-6.8-flash-lite,sensenova-6.8-flash
  ZHIPU_KEY         智谱 BigModel 的 Key（兜底识图）
  ZHIPU_BASE        默认 https://open.bigmodel.cn/api/paas/v4
  ZHIPU_MODELS      逗号分隔，默认 glm-4.6v
  AI_RETRIES        单个供应商限流时的重试次数，默认 2
  AI_TIMEOUT        单次请求超时秒数，默认 90

  AI_URL        OpenAI 兼容的 chat/completions 地址（本地调试用，优先级最高）
  AI_KEY        AI_URL 对应的 API Key
  AI_MODEL      AI_URL 对应的模型名（如 deepseek-v4.1-flash）
  AI_NO_PROXY   设为 1 时调用 AI 服务不走系统代理（本地模型通常需要）

  说明：识图按 本地 → 商汤 → 智谱 → Cloudflare 顺序尝试，取第一个成功的结果。

用户身份取自反向代理注入的 AUTH_HEADER 请求头（默认 X-Forwarded-User）。
部署时必须保证该头只能由你自己的代理写入：后端只监听回环地址，
且代理层校验通过后才注入此头，否则任何人都能伪造身份读写数据。
"""
import hashlib
import json
import mimetypes
import socket
import os
import re
import tempfile
import threading
import time
import urllib.request
import urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, unquote

DATA_DIR = Path(os.environ.get("DATA_DIR", "./.local-data"))
USERS_DIR = DATA_DIR / "users"
PORT = int(os.environ.get("PORT", "8899"))
BIND = os.environ.get("BIND", "127.0.0.1")
DEV_AUTH = os.environ.get("SD_DEV_AUTH", "") in ("1", "true", "True")
AUTH_HEADER = os.environ.get("AUTH_HEADER", "X-Forwarded-User").strip() or "X-Forwarded-User"
MAX_BODY = int(os.environ.get("MAX_BODY", str(50 * 1024 * 1024)))
# 静态站点根目录：默认取本文件上一级（项目根），设为 0 或 off 可关闭静态托管
_static = os.environ.get("WEB_ROOT", str(Path(__file__).resolve().parent.parent))
WEB_ROOT = Path(_static) if _static not in ("0", "off", "false") else None
# 参与版本指纹的前端文件：任一改动即视为新版本，用于提示用户刷新
VERSION_FILES = ("index.html", "app.js", "style.css", "shared/core.js", "shared/base.css")
_version_cache = {"mtime": None, "info": {"build": "", "builtAt": 0, "version": ""}}
CF_AI_TOKEN = os.environ.get("CF_AI_TOKEN", "").strip()
CF_ACCOUNT_ID = os.environ.get("CF_ACCOUNT_ID", "").strip()
CF_AI_MODEL = os.environ.get("CF_AI_MODEL", "@cf/mistralai/mistral-small-3.1-24b-instruct").strip()

AI_URL = os.environ.get("AI_URL", "").strip()
AI_KEY = os.environ.get("AI_KEY", "").strip()
AI_MODEL = os.environ.get("AI_MODEL", "").strip()
AI_NO_PROXY = os.environ.get("AI_NO_PROXY", "") in ("1", "true", "True")

SENSENOVA_KEY = os.environ.get("SENSENOVA_KEY", "").strip()
SENSENOVA_BASE = os.environ.get("SENSENOVA_BASE", "https://token.sensenova.cn/v1").strip().rstrip("/")
SENSENOVA_MODELS = [m.strip() for m in os.environ.get(
    "SENSENOVA_MODELS", "sensenova-6.8-flash-lite,sensenova-6.8-flash").split(",") if m.strip()]
ZHIPU_KEY = os.environ.get("ZHIPU_KEY", "").strip()
ZHIPU_BASE = os.environ.get("ZHIPU_BASE", "https://open.bigmodel.cn/api/paas/v4").strip().rstrip("/")
ZHIPU_MODELS = [m.strip() for m in os.environ.get("ZHIPU_MODELS", "glm-4.6v").split(",") if m.strip()]
AI_RETRIES = int(os.environ.get("AI_RETRIES", "2"))
AI_TIMEOUT = int(os.environ.get("AI_TIMEOUT", "90"))

USERS_DIR.mkdir(parents=True, exist_ok=True)
JOBS_DIR = DATA_DIR / "jobs"
JOBS_DIR.mkdir(parents=True, exist_ok=True)
# 「猜你要找」的全天排序缓存，按物品名集合做 key
SUGGEST_DIR = DATA_DIR / "suggest"
SUGGEST_DIR.mkdir(parents=True, exist_ok=True)

# 识图调用计数（按 UTC 日），仅内存估算，用于观察额度消耗
_ai_usage = {"day": "", "count": 0}


def ai_enabled():
    if AI_URL and AI_MODEL:
        return True
    if SENSENOVA_KEY or ZHIPU_KEY:
        return True
    return bool(CF_AI_TOKEN and CF_ACCOUNT_ID)


def _version_info():
    """前端版本信息：{version, build, builtAt}。
    version 来自项目根的 VERSION 文件（手写语义化版本），
    build 是参与文件的 mtime+size 指纹，builtAt 取其中最新 mtime（毫秒）。
    文件没变就复用上次结果，开销可忽略。"""
    if WEB_ROOT is None:
        return {"version": "", "build": "", "builtAt": 0}
    stats = []
    for rel in VERSION_FILES:
        try:
            st = (WEB_ROOT / rel).stat()
            stats.append((rel, int(st.st_mtime), st.st_size))
        except OSError:
            stats.append((rel, 0, 0))
    try:
        ver_st = (WEB_ROOT / "VERSION").stat()
        stats.append(("VERSION", int(ver_st.st_mtime), ver_st.st_size))
    except OSError:
        stats.append(("VERSION", 0, 0))
    key = tuple(stats)
    if _version_cache["mtime"] == key:
        return _version_cache["info"]
    try:
        version = (WEB_ROOT / "VERSION").read_text(encoding="utf-8").strip()
    except OSError:
        version = ""
    raw = "|".join("%s:%d:%d" % s for s in stats).encode("utf-8")
    info = {
        "version": version,
        "build": hashlib.sha1(raw).hexdigest()[:12],
        "builtAt": max(s[1] for s in stats) * 1000,
    }
    _version_cache.update({"mtime": key, "info": info})
    return info


def build_stamp():
    return _version_info()["build"]


def _clamp01(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return max(0.0, min(1.0, f))


def _norm_box(raw):
    """校验并归一化 box 到 0~1。兼容 0~1 与 0~1000 两种坐标系。
    无效返回 None。"""
    if not isinstance(raw, (list, tuple)) or len(raw) != 4:
        return None
    try:
        vals = [float(v) for v in raw]
    except (TypeError, ValueError):
        return None
    # 有任一分量 > 1 时视为 0~1000 归一化坐标（真实框不可能全部落在左上 0.1%）
    if max(vals) > 1.0:
        vals = [v / 1000.0 for v in vals]
    vals = [_clamp01(v) for v in vals]
    if any(v is None for v in vals):
        return None
    x1, y1, x2, y2 = vals
    if x2 <= x1 or y2 <= y1:
        return None
    return [round(x1, 4), round(y1, 4), round(x2, 4), round(y2, 4)]


_NAME_BOX_RE = re.compile(
    r'"name"\s*:\s*"([^"]{1,40})"(?:\s*,\s*"(?:box|bbox)"\s*:\s*\[\s*([-\d.,\s]+?)\s*\])?'
)
_QUOTED_RE = re.compile(r'"([^"\\]{1,40})"')
_BAD_NAME_CHARS = set('{}[]:"')


def _repair_brackets(s):
    """修模型常见的括号噪声：box 数组后多一个 ]（[70,210,920,890]]}）。"""
    prev = None
    cur = s
    while prev != cur:
        prev = cur
        cur = re.sub(r"\]\s*\]\s*(\})", r"]\1", cur)
        cur = re.sub(r"\]\s*\]\s*(,)", r"]\1", cur)
    return cur


def _try_json_list(s):
    jm = re.search(r"\[[\s\S]*\]", s)
    if not jm:
        return None
    for cand in (jm.group(0), _repair_brackets(jm.group(0))):
        try:
            parsed = json.loads(cand)
        except Exception:
            continue
        if isinstance(parsed, list):
            return parsed
    return None


def _extract_name_boxes(s):
    """从有括号噪声的文本里逐个抓 {"name":..,"box":[..]}，容错性最好。"""
    out = []
    for name, box in _NAME_BOX_RE.findall(s):
        nums = [p for p in re.split(r"[,\s]+", box.strip()) if p]
        item = {"name": name.strip()}
        if len(nums) == 4:
            b = _norm_box(nums)
            if b:
                item["box"] = b
        out.append(item)
    return out


def _parse_items(text):
    """从模型输出提取 [{name, box?}]。兼容：
    - [{"name":"毛巾","box":[x1,y1,x2,y2]}]  （带位置，0~1 或 0~1000）
    - ["毛巾","洗发水"]                       （仅名字）
    - 带括号噪声的 JSON（模型偶尔多写一个 ]）
    - 逗号分隔字符串
    box 缺失或非法时省略该字段。"""
    raw = []
    if isinstance(text, (list, tuple)):
        raw = list(text)
    else:
        s = str(text or "")
        parsed = _try_json_list(s)
        if parsed:
            raw = parsed
        elif '"name"' in s:
            raw = _extract_name_boxes(s)
        else:
            quoted = _QUOTED_RE.findall(s)
            if quoted and len(quoted) <= 15:
                raw = quoted
            else:
                raw = [x.strip(" •-。\n\r\t\"'") for x in re.split(r"[,，\n]", s) if x.strip()]

    seen = set()
    out = []
    for x in raw:
        name = ""
        box = None
        if isinstance(x, dict):
            name = str(x.get("name") or x.get("label") or "").strip()
            box = _norm_box(x.get("box") or x.get("bbox"))
        elif isinstance(x, (list, tuple)):
            # 可能是 ["名称",[x1,y1,x2,y2]]
            for part in x:
                if isinstance(part, str) and not name:
                    name = part.strip()
                elif isinstance(part, (list, tuple)) and box is None:
                    box = _norm_box(part)
        else:
            name = str(x).strip()
        if not name or len(name) > 20 or name in seen:
            continue
        # 过滤括号噪声切出来的碎片（如 box":[70、210）
        if _BAD_NAME_CHARS & set(name) or name.replace(".", "").isdigit():
            continue
        seen.add(name)
        item = {"name": name}
        if box:
            item["box"] = box
        out.append(item)
        if len(out) >= 12:
            break
    return out


RECOGNIZE_PROMPT = (
    "这是一张家里收纳空间（柜子/抽屉/架子/桌面）的照片。"
    "只列出照片中真实可见的物品，用简洁的中文名词命名，"
    "不要猜测、不要编造看不到的东西，不要因为场景联想补充常见物品。"
    "每种物品只出现一次。"
    "对每个物品给出位置 box=[x1,y1,x2,y2]，采用 0~1000 归一化坐标，原点在左上角。"
    '只输出 JSON 数组，最多 10 项，格式：[{"name":"中文名","box":[100,200,300,500]}]。'
    "不要解释、不要代码块。"
)

SUGGEST_PLAN_PROMPT = (
    "下面是用户家里已登记的物品名称。请为一天中的每个时段各排一次序，"
    "说明该时段最可能被找出来用的物品，最可能的放最前面。\n"
    "时段：{slots}\n"
    "考虑作息：清晨洗漱/出门，上午办公，中午餐具，下午工具，傍晚厨房，夜里药品/助眠。\n"
    "每个时段的数组都必须原样包含全部给定名称，不许新增、改写或去重。\n"
    '只输出一个 JSON 对象，键是时段名，值是字符串数组，'
    '例如：{{"早上":["牙刷","钥匙"],"夜里":["药","水杯"]}}。\n'
    "不要解释、不要代码块。"
)

# 一天里的时段：一次排序覆盖全天，之后每小时直接查表，不再调模型
SUGGEST_SLOTS = (
    ("深夜", 0, 5),
    ("早上", 5, 9),
    ("上午", 9, 11),
    ("中午", 11, 14),
    ("下午", 14, 18),
    ("晚上", 18, 21),
    ("夜里", 21, 24),
)
SUGGEST_PLAN_VERSION = 2
SUGGEST_MAX_NAMES = 200
SUGGEST_PLAN_KEEP = 500               # 排序缓存文件上限，超过才清最旧的
SUGGEST_HOUR_GRACE = 15               # 整点后稍等几秒再算，避开同一秒的其它任务


def _beijing_now():
    """北京时间（UTC+8），不依赖服务器本地时区。"""
    return time.gmtime(time.time() + 8 * 3600)


def _period_name(hour):
    for label, lo, hi in SUGGEST_SLOTS:
        if lo <= hour < hi:
            return label
    return "深夜"


def _suggest_local(names, hour=None):
    """无 AI 时的兜底排序：时段关键词命中优先，其余保持原顺序。"""
    rules = [
        ((5, 9), ("牙刷", "牙膏", "洗面奶", "毛巾", "剃须", "钥匙", "钱包", "伞", "眼镜", "早餐")),
        ((9, 11), ("充电线", "充电器", "笔记本", "电脑", "钥匙", "文件", "耳机")),
        ((11, 14), ("餐具", "饭盒", "水杯", "筷子", "药", "纸巾")),
        ((14, 18), ("螺丝刀", "工具", "胶带", "充电线", "剪刀", "电池", "快递")),
        ((18, 21), ("锅", "调料", "洗衣液", "垃圾袋", "睡衣", "围裙", "碗")),
        ((21, 24), ("药", "水杯", "充电线", "眼罩", "耳塞", "睡衣", "体温计")),
        ((0, 5), ("药", "水杯", "体温计", "手电", "纸巾")),
    ]
    h = _beijing_now().tm_hour if hour is None else hour
    words = [w for (lo, hi), ws in rules if lo <= h < hi for w in ws]

    def score(n):
        return sum(3 for w in words if w in n)

    return sorted(names, key=lambda n: -score(n))


def _clean_names(names):
    clean, seen = [], set()
    for n in names:
        s = str(n or "").strip()
        if s and s not in seen and len(s) <= 20:
            seen.add(s)
            clean.append(s)
    return clean


def _fill_slot(order, clean, hour):
    """把模型给的顺序裁到现有物品，缺的名字按本地时段规则补在后面。"""
    out, used = [], set()
    for n in order:
        s = str(n or "").strip()
        if s in clean and s not in used:
            used.add(s)
            out.append(s)
    rest = [n for n in clean if n not in used]
    return out + _suggest_local(rest, hour)


def _local_plan(clean):
    return {label: _suggest_local(clean, lo) for label, lo, _ in SUGGEST_SLOTS}


def _plan_key(clean):
    raw = json.dumps(sorted(clean), ensure_ascii=False)
    return hashlib.sha256(("v%d|" % SUGGEST_PLAN_VERSION + raw).encode("utf-8")).hexdigest()[:32]


def _plan_file(key):
    return SUGGEST_DIR / (key + ".json")


def _read_plan(key, labels):
    """读缓存；缺任何一个当前时段都算未命中，这样以后加时段不用改前端。"""
    path = _plan_file(key)
    if not path.exists():
        return None
    try:
        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)
        slots = data.get("slots") if isinstance(data, dict) else None
        if not isinstance(slots, dict):
            return None
        if any(not isinstance(slots.get(label), list) or not slots.get(label) for label in labels):
            return None
        return data
    except Exception:
        return None


def _write_plan(key, plan):
    path = _plan_file(key)
    fd, tmp = tempfile.mkstemp(prefix=".sd-sug-", dir=str(SUGGEST_DIR))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(plan, f, ensure_ascii=False, separators=(",", ":"))
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    # 缓存文件只按数量兜底清理，不按时间过期：
    # 物品不动就一直用同一份排序，不会再调模型
    files = []
    for old in SUGGEST_DIR.glob("*.json"):
        try:
            files.append((old.stat().st_mtime, old))
        except OSError:
            pass
    files.sort(reverse=True)
    for _, old in files[SUGGEST_PLAN_KEEP:]:
        try:
            old.unlink()
        except OSError:
            pass


def suggest_plan(names, allow_call=True):
    """生成「全天各时段」的完整排序，返回 {slots, segments, via, cached, generatedAt}。

    物品名集合没变就直接用缓存，不会再调模型；
    模型给的顺序会裁到现有物品，缺的补在末尾，所以新增物品不必重算。
    allow_call=False 时只查缓存，没有就返回本地规则（后台定时重算用它，避免并发调模型）。
    任何异常都退回本地时段规则，接口不报错。"""
    clean = _clean_names(names)[:SUGGEST_MAX_NAMES]
    labels = [label for label, _, _ in SUGGEST_SLOTS]
    segments = [{"name": label, "from": lo, "to": hi} for label, lo, hi in SUGGEST_SLOTS]
    now = int(time.time())
    if len(clean) < 2:
        return {"slots": _local_plan(clean), "segments": segments,
                "via": "local", "cached": False, "generatedAt": now}

    key = _plan_key(clean)
    plan = _read_plan(key, labels)
    if plan:
        return {"slots": plan["slots"], "segments": segments, "via": plan.get("via", "ai"),
                "cached": True, "generatedAt": int(plan.get("generatedAt", 0))}

    fallback = {"slots": _local_plan(clean), "segments": segments,
                "via": "local", "cached": False, "generatedAt": now}
    if not allow_call or not ai_enabled():
        return fallback

    prompt = SUGGEST_PLAN_PROMPT.format(slots="、".join(labels))
    text = "候选物品（JSON）：" + json.dumps(clean, ensure_ascii=False)
    providers = _suggest_providers(prompt, text, lambda t: _parse_plan(t, labels))
    if not providers:
        return fallback
    try:
        got, via = _try_chain(providers)
    except Exception as e:
        print("AI 排序失败，退回本地规则：", repr(e))
        return fallback

    slots = {}
    for label, lo, _ in SUGGEST_SLOTS:
        slots[label] = _fill_slot(got.get(label) or [], clean, lo)
    plan = {"v": SUGGEST_PLAN_VERSION, "generatedAt": now, "via": via, "slots": slots}
    _write_plan(key, plan)
    return {"slots": slots, "segments": segments, "via": via, "cached": False, "generatedAt": now}


def state_item_names(state):
    """从一份状态里取出去重后的物品名，与前端 sugGroups 的口径一致。"""
    names, seen = [], set()
    for node in (state or {}).get("nodes") or []:
        for it in node.get("items") or []:
            nm = str((it or {}).get("name") or "").strip()
            k = nm.lower()
            if nm and k not in seen:
                seen.add(k)
                names.append(nm)
    return names


# 排序不在保存时生成：整点扫描一遍所有用户，只对「还没有排序」的物品名集合调一次模型。
# 物品不动就永远命中缓存，整点也不会再调；物品变了才在下个整点生成一次。
_hour_lock = threading.Lock()
_hour_timer = {"timer": None}
_plan_failed = {}                     # plan_key -> 上次失败时间
SUGGEST_RETRY_AFTER = 6 * 3600        # 同一套物品名生成失败后，隔多久再试


def _seconds_to_next_hour():
    """到下一个整点（+ 少许宽限）还有多久。整点按 UTC 取，北京时间的整点同样对齐。"""
    return max(1.0, 3600 - (time.time() % 3600)) + SUGGEST_HOUR_GRACE


def _scan_plans():
    """整点任务：把所有用户当前物品名集合里还没有排序的各生成一次。

    命中缓存就跳过——所以物品没变动时，这里一次模型都不会调。"""
    labels = [label for label, _, _ in SUGGEST_SLOTS]
    now = time.time()
    done = set()
    for path in USERS_DIR.glob("*.json"):
        try:
            with path.open("r", encoding="utf-8") as f:
                state = (json.load(f) or {}).get("state")
        except Exception:
            continue
        names = _clean_names(state_item_names(state))[:SUGGEST_MAX_NAMES]
        if len(names) < 2:
            continue
        key = _plan_key(names)
        if key in done or _read_plan(key, labels):
            continue
        if now - _plan_failed.get(key, 0) < SUGGEST_RETRY_AFTER:
            continue
        done.add(key)
        try:
            suggest_plan(names)
        except Exception as e:
            print("整点排序失败：", repr(e))
            _plan_failed[key] = now
        if not _read_plan(key, labels):
            _plan_failed[key] = time.time()


def _hour_tick():
    with _hour_lock:
        _hour_timer["timer"] = None
    if ai_enabled():
        try:
            _scan_plans()
        except Exception as e:
            print("整点扫描失败：", repr(e))
    _arm_hour_timer()


def _arm_hour_timer():
    with _hour_lock:
        if _hour_timer["timer"] is not None:
            return
        t = threading.Timer(_seconds_to_next_hour(), _hour_tick)
        t.daemon = True
        _hour_timer["timer"] = t
        t.start()


def _post_json(url, body, headers, timeout):
    handlers = []
    if AI_NO_PROXY:
        handlers.append(urllib.request.ProxyHandler({}))
    opener = urllib.request.build_opener(*handlers) if handlers else urllib.request.build_opener()
    req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST")
    with opener.open(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _chat_messages(image_data_url, prompt=RECOGNIZE_PROMPT):
    return [
        {"role": "system", "content": "你是严谨的图像标注助手，只输出 JSON 数组。"},
        {"role": "user", "content": [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": image_data_url}},
        ]},
    ]


def _choices_text(result):
    """从 OpenAI 风格返回里取 content（商汤可能把结果放在 reasoning 字段）。"""
    msg = ((result.get("choices") or [{}])[0].get("message") or {})
    text = msg.get("content") or ""
    if not text:
        text = msg.get("reasoning_content") or ""
    return text


def _is_rate_limited(e):
    """限流/过载：HTTP 429、1305、或响应体提到 rate/limit/访问量过大。"""
    if isinstance(e, urllib.error.HTTPError):
        if e.code == 429:
            return True
        try:
            body = e.read()[:400].decode("utf-8", "replace")
        except Exception:
            return False
        low = body.lower()
        return ("1305" in body or "rate" in low or "limit" in low
                or "访问量" in body or "too many" in low)
    return False


def _parse_plan(text, labels):
    """从模型输出里取出 {时段: [名字]}，容忍代码块和多余说明。"""
    body = (text or "").strip()
    m = re.search(r"\{[\s\S]*\}", body)
    if not m:
        return {}
    try:
        parsed = json.loads(m.group(0))
    except Exception:
        return {}
    if not isinstance(parsed, dict):
        return {}
    out = {}
    for label in labels:
        arr = parsed.get(label)
        if isinstance(arr, list):
            out[label] = [x for x in arr if isinstance(x, str)]
    return out


def _call_suggest_json(base, key, model, prompt, names_text, bare_base64, extra=None):
    """纯文本排序调用，复用 OpenAI 兼容协议（不需要图片）。
    一次要输出全天各时段的完整排序，token 上限随候选数量放宽，留足冗余。"""
    if bare_base64 and names_text.startswith("data:"):
        names_text = names_text.split(",", 1)[-1]
    slots_n = len(SUGGEST_SLOTS)
    names_n = names_text.count('","') + 1
    body = {
        "model": model,
        "messages": [
            {"role": "system", "content": "你是只输出 JSON 的助手。"},
            {"role": "user", "content": prompt + "\n\n" + names_text},
        ],
        # 每个名字约 5 token，乘上时段数再加 800 余量，避免物品多时被截断
        "max_tokens": min(16000, 800 + slots_n * names_n * 6),
        "temperature": 0.2,
    }
    if extra:
        body.update(extra)
    headers = {"Content-Type": "application/json", "Authorization": "Bearer " + key}
    result = _post_json(base + "/chat/completions", body, headers, 120)
    return _choices_text(result)


def _suggest_providers(prompt, names_text, parse):
    """按 本地 → 商汤 → 智谱 的顺序给出供应商，每个都过一遍 parse。"""
    providers = []
    if AI_URL and AI_MODEL:
        providers.append(("local:" + AI_MODEL,
                          lambda: parse(_call_suggest_json(
                              AI_URL.rsplit("/chat/completions", 1)[0],
                              AI_KEY, AI_MODEL, prompt, names_text, False))))
    if SENSENOVA_KEY:
        no_think = {"thinking": {"type": "disabled"}}
        for m in SENSENOVA_MODELS:
            providers.append(("sensenova:" + m,
                              lambda m=m: parse(_call_suggest_json(
                                  SENSENOVA_BASE, SENSENOVA_KEY, m,
                                  prompt, names_text, False, no_think))))
    if ZHIPU_KEY:
        for m in ZHIPU_MODELS:
            providers.append(("zhipu:" + m,
                              lambda m=m: parse(_call_suggest_json(
                                  ZHIPU_BASE, ZHIPU_KEY, m, prompt, names_text, True))))
    return providers


def _call_openai_compat(base, key, model, image_data_url, timeout=None, bare_base64=False, extra=None):
    """调用 OpenAI 兼容接口识图，返回 [{name, box?}]。
    bare_base64=True 时把 data URI 拆成裸 base64（智谱需要）。
    extra 为附加的请求字段（如商汤的 thinking 开关）。"""
    if bare_base64 and image_data_url.startswith("data:"):
        image_data_url = image_data_url.split(",", 1)[-1]
    body = {
        "model": model,
        "messages": _chat_messages(image_data_url),
        "max_tokens": 1600,
        "temperature": 0.1,
    }
    if extra:
        body.update(extra)
    headers = {"Content-Type": "application/json", "Authorization": "Bearer " + key}
    result = _post_json(base + "/chat/completions", body, headers, timeout or AI_TIMEOUT)
    return _parse_items(_choices_text(result))


def _try_chain(providers):
    """按顺序尝试供应商，返回 (items, label)。限流时退避重试，其它错误直接跳到下一个。"""
    errors = []
    for label, fn in providers:
        for attempt in range(AI_RETRIES + 1):
            try:
                items = fn()
                if items:
                    return items, label
                errors.append(f"{label}: 空结果")
                break
            except urllib.error.HTTPError as e:
                if _is_rate_limited(e) and attempt < AI_RETRIES:
                    wait = 1.5 * (attempt + 1)
                    print(f"AI {label} 限流，{wait:.1f}s 后重试 ({attempt+1}/{AI_RETRIES})")
                    time.sleep(wait)
                    continue
                errors.append(f"{label}: HTTP {e.code}")
                break
            except Exception as e:
                errors.append(f"{label}: {type(e).__name__}")
                break
    raise RuntimeError("所有识图供应商均失败：" + "；".join(errors))


def recognize(image_data_url: str):
    """识图兜底链：本地调试 → 商汤 → 智谱 → Cloudflare。返回 [{name, box?}]。"""
    providers = []
    if AI_URL and AI_MODEL:
        providers.append(("local:" + AI_MODEL,
                          lambda: _call_openai_compat(AI_URL.rsplit("/chat/completions", 1)[0],
                                                      AI_KEY, AI_MODEL, image_data_url)))
    if SENSENOVA_KEY:
        # 商汤默认带思考过程，会吃光 max_tokens 导致 content 为空，显式关闭
        no_think = {"thinking": {"type": "disabled"}}
        for m in SENSENOVA_MODELS:
            providers.append(("sensenova:" + m,
                              lambda m=m: _call_openai_compat(SENSENOVA_BASE, SENSENOVA_KEY, m,
                                                              image_data_url, extra=no_think)))
    if ZHIPU_KEY:
        for m in ZHIPU_MODELS:
            providers.append(("zhipu:" + m,
                              lambda m=m: _call_openai_compat(ZHIPU_BASE, ZHIPU_KEY, m, image_data_url,
                                                              bare_base64=True)))
    if CF_AI_TOKEN and CF_ACCOUNT_ID:
        providers.append(("cf:" + CF_AI_MODEL, lambda: call_workers_ai(image_data_url)))
    if not providers:
        raise RuntimeError("未配置任何识图供应商")
    items, label = _try_chain(providers)
    _ai_usage["count"] += 1
    print(f"AI 识图成功 via {label}: {len(items)} 项")
    return items


def call_workers_ai(image_data_url: str):
    """调用 Cloudflare Workers AI 视觉模型，返回 [{name, box?}]。"""
    prompt = (
        "这是一张家里收纳空间（柜子/抽屉/架子/桌面）的照片。"
        "只列出照片中真实可见的物品，用简洁的中文名词命名，"
        "不要猜测、不要编造看不到的东西，不要因为场景联想补充常见物品。"
        "每种物品只出现一次。"
        "对每个物品给出归一化位置 box=[x1,y1,x2,y2]，x、y 取 0~1，原点在左上角。"
        '只输出 JSON 数组，最多 10 项，格式：[{"name":"中文名","box":[0.1,0.2,0.3,0.5]}]。'
        "不要解释、不要代码块。"
    )
    schema = {
        "type": "array",
        "items": {
            "type": "object",
            "properties": {
                "name": {"type": "string"},
                "box": {"type": "array", "items": {"type": "number"}, "minItems": 4, "maxItems": 4},
            },
            "required": ["name", "box"],
        },
    }
    body = {
        "messages": [
            {"role": "system", "content": "你是严谨的图像标注助手，只输出 JSON 数组。"},
            {"role": "user", "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": image_data_url}},
            ]},
        ],
        "max_tokens": 1000,
        "temperature": 0.1,
        "guided_json": schema,
    }
    url = (
        "https://api.cloudflare.com/client/v4/accounts/"
        + CF_ACCOUNT_ID + "/ai/run/" + CF_AI_MODEL
    )
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Authorization": "Bearer " + CF_AI_TOKEN,
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        result = json.loads(resp.read().decode("utf-8"))
    res = result.get("result") or {}
    # 兼容两种返回：{response: "..."} 与 OpenAI 风格 {choices:[{message:{content}}]}
    text = res.get("response")
    if not text:
        ch = (res.get("choices") or [{}])[0]
        msg = ch.get("message") or {}
        text = msg.get("content") or ""
    return _parse_items(text)


# ---------------------------------------------------------
# 识别任务队列：POST 建任务 → 后台线程识别 → 结果落盘，前端轮询
# 任务按用户邮箱隔离，存 DATA_DIR/jobs/<userkey>/<jobId>.json
# ---------------------------------------------------------
_job_q = []
_job_cv = threading.Condition()
_job_seq = {"n": 0}


def job_dir(email: str) -> Path:
    d = JOBS_DIR / user_key(email)
    d.mkdir(parents=True, exist_ok=True)
    return d


def job_file(email: str, job_id: str) -> Path:
    safe = re.sub(r"[^A-Za-z0-9_-]", "", job_id)[:64]
    return job_dir(email) / (safe + ".json")


def _write_job_at(path: Path, job: dict):
    fd, tmp = tempfile.mkstemp(prefix=".job-", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(job, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def _read_job_at(path: Path):
    if not path.exists():
        return None
    try:
        with path.open("r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def write_job(email: str, job: dict):
    _write_job_at(job_file(email, job["id"]), job)


def read_job(email: str, job_id: str):
    return _read_job_at(job_file(email, job_id))


def _job_worker():
    while True:
        with _job_cv:
            while not _job_q:
                _job_cv.wait()
            path = _job_q.pop(0)
        job = _read_job_at(path)
        if not job or job.get("status") not in ("queued", "running"):
            continue
        job["status"] = "running"
        job["updatedAt"] = int(time.time() * 1000)
        _write_job_at(path, job)
        try:
            items = recognize(job.get("image", ""))
            job["status"] = "done"
            job["items"] = items
        except urllib.error.HTTPError as e:
            detail = e.read()[:200].decode("utf-8", "replace")
            print("job AI HTTP error", e.code, detail)
            job["status"] = "error"
            job["error"] = "AI 服务返回 " + str(e.code)
        except Exception as e:
            print("job AI error", repr(e))
            job["status"] = "error"
            job["error"] = "AI 识别失败"
        job["updatedAt"] = int(time.time() * 1000)
        job.pop("image", None)  # 识别完不再保留原图，省磁盘
        _write_job_at(path, job)


def enqueue_job(email: str, image: str) -> dict:
    _job_seq["n"] += 1
    job_id = "job_%d_%d" % (int(time.time() * 1000), _job_seq["n"])
    job = {
        "id": job_id, "status": "queued", "items": [], "error": "",
        "image": image, "createdAt": int(time.time() * 1000),
        "updatedAt": int(time.time() * 1000),
    }
    path = job_file(email, job_id)
    _write_job_at(path, job)
    with _job_cv:
        _job_q.append(path)
        _job_cv.notify()
    return job


def _requeue_stranded():
    """服务重启会丢掉内存队列，把落盘的 queued/running 任务重新入队。"""
    n = 0
    for path in JOBS_DIR.glob("*/*.json"):
        job = _read_job_at(path)
        if not job or job.get("status") not in ("queued", "running"):
            continue
        if not job.get("image"):
            job["status"] = "error"
            job["error"] = "任务中断，请重新识别"
            _write_job_at(path, job)
            continue
        job["status"] = "queued"
        _write_job_at(path, job)
        _job_q.append(path)
        n += 1
    if n:
        print(f"重启恢复 {n} 个未完成的识别任务")


def start_worker():
    _requeue_stranded()
    t = threading.Thread(target=_job_worker, name="sd-recognize-worker", daemon=True)
    t.start()


def public_job(job: dict) -> dict:
    return {
        "id": job.get("id"), "status": job.get("status"),
        "items": job.get("items") or [], "error": job.get("error") or "",
        "updatedAt": job.get("updatedAt", 0),
    }


def user_key(email: str) -> str:
    return hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()[:32]


def user_file(email: str) -> Path:
    return USERS_DIR / (user_key(email) + ".json")


def read_state(email: str):
    path = user_file(email)
    if not path.exists():
        return None
    try:
        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict) or not isinstance(data.get("state", {}).get("nodes"), list):
            return None
        return data
    except Exception:
        return None


def write_state(email: str, state: dict, updated_at: int) -> int:
    path = user_file(email)
    payload = {"email": email, "updatedAt": updated_at, "state": state}
    fd, tmp = tempfile.mkstemp(prefix=".sd-", dir=str(USERS_DIR))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
            f.flush()
            os.fsync(f.fileno())
        if path.exists():
            backup = path.with_suffix(".json.bak")
            os.replace(path, backup)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    return updated_at


class Handler(BaseHTTPRequestHandler):
    server_version = "StorageDirectorySync/1.0"

    def log_message(self, fmt, *args):
        # 不打印请求头，避免用户身份进入日志
        pass

    def _cors(self):
        if DEV_AUTH:
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Dev-User, " + AUTH_HEADER)
            self.send_header("Access-Control-Allow-Methods", "GET, PUT, OPTIONS")

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _email(self):
        email = (self.headers.get(AUTH_HEADER) or "").strip()
        if not email and DEV_AUTH:
            email = (self.headers.get("X-Dev-User") or "dev@example.com").strip()
        if not email or "@" not in email:
            return None
        return email.lower()

    def do_OPTIONS(self):
        self._json(204, {})

    def _serve_static(self, path):
        """提供前端静态文件（本地部署用）。路径穿越防护 + 目录默认 index.html。"""
        if WEB_ROOT is None:
            return self._json(404, {"error": "not found"})
        try:
            rel = unquote(path).lstrip("/")
            if not rel:
                rel = "index.html"
            target = (WEB_ROOT / rel).resolve()
            root = WEB_ROOT.resolve()
            if root not in target.parents and target != root:
                return self._json(403, {"error": "forbidden"})
            if target.is_dir():
                target = target / "index.html"
            if not target.is_file():
                return self._json(404, {"error": "not found"})
            ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
            if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
                ctype += "; charset=utf-8"
            data = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.send_header("X-Build", build_stamp())
            self.end_headers()
            self.wfile.write(data)
        except Exception as e:
            return self._json(500, {"error": "static error: " + str(e)})

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            return self._json(200, {"ok": True, "ai": ai_enabled(), "build": build_stamp()})
        if path == "/api/version":
            info = _version_info()
            return self._json(200, {
                "ok": True,
                "version": info["version"],
                "build": info["build"],
                "builtAt": info["builtAt"],
            })
        if path.startswith("/api/recognize/jobs/"):
            if not email:
                return self._json(401, {"error": "missing authenticated email"})
            job_id = path[len("/api/recognize/jobs/"):].strip("/")
            job = read_job(email, job_id)
            if not job:
                return self._json(404, {"ok": False, "error": "job not found"})
            return self._json(200, {"ok": True, "job": public_job(job)})
        if path == "/api/state":
            email = self._email()
            if not email:
                return self._json(401, {"error": "missing authenticated email"})
            record = read_state(email)
            return self._json(200, {
                "ok": True,
                "state": record["state"] if record else None,
                "updatedAt": record["updatedAt"] if record else 0,
            })
        if path.startswith("/api/"):
            return self._json(404, {"error": "not found"})
        return self._serve_static(path)

    def do_POST(self):
        path = urlparse(self.path).path
        if path not in ("/api/recognize", "/api/recognize/jobs", "/api/suggest"):
            return self._json(404, {"error": "not found"})
        email = self._email()
        if not email:
            return self._json(401, {"error": "missing authenticated email"})
        if path == "/api/suggest":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                payload = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}
                names = payload.get("names") if isinstance(payload, dict) else None
            except Exception:
                return self._json(400, {"ok": False, "error": "invalid json"})
            if not isinstance(names, list):
                return self._json(400, {"ok": False, "error": "names must be a list"})
            # 只读缓存：没有就先用本地时段规则，等下个整点由后台生成
            plan = suggest_plan(names, allow_call=False)
            return self._json(200, {
                "ok": True,
                "slots": plan["slots"],
                "segments": plan["segments"],
                "via": plan["via"],
                "cached": plan["cached"],
                "generatedAt": plan["generatedAt"],
                "slot": _period_name(_beijing_now().tm_hour),
            })
        if not ai_enabled():
            return self._json(503, {"ok": False, "error": "AI 未配置"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self._json(400, {"ok": False, "error": "bad content length"})
        if length <= 0 or length > MAX_BODY:
            return self._json(413, {"ok": False, "error": "payload too large"})
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            image = payload.get("image", "")
        except Exception:
            return self._json(400, {"ok": False, "error": "invalid json"})
        if not isinstance(image, str) or len(image) < 100:
            return self._json(400, {"ok": False, "error": "missing image"})
        # 计数（UTC 日）
        day = time.strftime("%Y-%m-%d", time.gmtime())
        if _ai_usage["day"] != day:
            _ai_usage["day"], _ai_usage["count"] = day, 0
        _ai_usage["count"] += 1
        if path == "/api/recognize/jobs":
            job = enqueue_job(email, image)
            return self._json(202, {"ok": True, "job": public_job(job), "usageToday": _ai_usage["count"]})
        try:
            items = recognize(image)
            return self._json(200, {"ok": True, "items": items,
                                    "usageToday": _ai_usage["count"]})
        except urllib.error.HTTPError as e:
            detail = e.read()[:300].decode("utf-8", "replace")
            print("AI HTTP error", e.code, detail)
            return self._json(502, {"ok": False, "error": "AI 服务返回 " + str(e.code)})
        except Exception as e:
            print("AI error", repr(e))
            return self._json(502, {"ok": False, "error": "AI 识别失败"})

    def do_PUT(self):
        path = urlparse(self.path).path
        if path != "/api/state":
            return self._json(404, {"error": "not found"})
        email = self._email()
        if not email:
            return self._json(401, {"error": "missing authenticated email"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self._json(400, {"error": "bad content length"})
        if length <= 0 or length > MAX_BODY:
            return self._json(413, {"error": "payload too large"})
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            return self._json(400, {"error": "invalid json"})
        state = payload.get("state")
        if not isinstance(state, dict) or not isinstance(state.get("nodes"), list):
            return self._json(400, {"error": "invalid state"})
        updated_at = payload.get("updatedAt")
        if not isinstance(updated_at, (int, float)):
            updated_at = int(time.time() * 1000)
        updated_at = int(updated_at)
        write_state(email, state, updated_at)
        return self._json(200, {"ok": True, "updatedAt": updated_at})


class DualStackServer(ThreadingHTTPServer):
    """同时监听 IPv4 + IPv6，避免 macOS 上 localhost 解析到 ::1 连不上。"""
    address_family = socket.AF_INET6

    def server_bind(self):
        try:
            self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        except OSError:
            pass
        super().server_bind()


def main():
    if ai_enabled():
        start_worker()
        _arm_hour_timer()
    if BIND in ("0.0.0.0", "::", "*"):
        server = DualStackServer(("::", PORT), Handler)
        shown = "localhost"
    else:
        server = ThreadingHTTPServer((BIND, PORT), Handler)
        shown = BIND
    print(f"StorageDirectory on http://{shown}:{PORT}/  data={DATA_DIR}  dev_auth={DEV_AUTH}  ai={ai_enabled()}  web={WEB_ROOT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
