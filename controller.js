// Controller support for EaglerForge (version 5)
window.__padForce = true;
// Controller support for Eaglercraft 1.8 / 1.12
(function () {
  if (window.__padMod) return;
  window.__padMod = true;

  const isEagler = () => !!(window.__padForce || window.eaglercraftXOpts || window.eaglercraftOpts || /eagler/i.test(document.title + location.href));
  // keep the game's picture readable so menus can be recognised (must run before the game starts)
  const realGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, opts) {
    if (/webgl/.test(type) && isEagler()) opts = Object.assign({}, opts, { preserveDrawingBuffer: true });
    return realGetContext.call(this, type, opts);
  };

  // [id, label, default button, key info [key, code, keyCode]]
  const ACTIONS = [
    ["jump", "Jump", 0, [" ", "Space", 32]],
    ["sneak", "Sneak", 1, ["Shift", "ShiftLeft", 16]],
    ["drop", "Drop item", 2, ["q", "KeyQ", 81]],
    ["inv", "Inventory", 3, ["e", "KeyE", 69]],
    ["prevSlot", "Previous slot", 4], ["nextSlot", "Next slot", 5],
    ["use", "Use / place", 6], ["attack", "Attack / mine", 7],
    ["keyboard", "On-screen keyboard", 8],
    ["esc", "Pause / close", 9, ["Escape", "Escape", 27]],
    ["sprint", "Sprint", 10, ["r", "KeyR", 82]],
    ["cursorMode", "Cursor mode", 11],
    ["view", "Change view", 12, ["F5", "F5", 116]],
    ["chat", "Chat", 13, ["t", "KeyT", 84]],
    ["debug", "Debug screen (F3)", 14, ["F3", "F3", 114]],
    ["tablist", "Player list (Tab)", 15, ["Tab", "Tab", 9]],
    ["pick", "Pick block", -1],
    ["menuClick", "Menu: click", 0], ["menuBack", "Menu: back", 1], ["menuSplit", "Menu: split / place one", 2], ["menuShift", "Menu: quick move", 3]
  ];
  const MOVE = { w: ["w", "KeyW", 87], a: ["a", "KeyA", 65], s: ["s", "KeyS", 83], d: ["d", "KeyD", 68] };
  const NAMES = {
    xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3", "D-Up", "D-Down", "D-Left", "D-Right", "Guide"],
    ps: ["Cross", "Circle", "Square", "Triangle", "L1", "R1", "L2", "R2", "Share/Create", "Options", "L3", "R3", "D-Up", "D-Down", "D-Left", "D-Right", "PS", "Touchpad"]
  };
  NAMES.switch = ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "-", "+", "LS", "RS", "D-Up", "D-Down", "D-Left", "D-Right", "Home", "Capture"];
  const STORE = "padModSettings";

  const newProfile = name => ({
    name, look: 900, cursor: 700, dead: 0.2, invertY: false,
    binds: Object.fromEntries(ACTIONS.map(a => [a[0], a[2]]))
  });
  let cfg = { current: 0, osk: true, style: "auto", profiles: [newProfile("Profile 1")] };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved && saved.profiles && saved.profiles.length) cfg = Object.assign(cfg, saved);
  } catch (e) {}
  // settings saved by the older version lack the newer actions
  cfg.profiles.forEach(p => { if (p.binds.menuSplit === undefined) delete p.binds.menuShift; });
  cfg.profiles.forEach(p => p.binds = Object.assign(newProfile("").binds, p.binds));
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} };
  const profile = () => cfg.profiles[cfg.current] || cfg.profiles[0];

  const held = {};
  let lastPressed = "nothing", drag = null;
  const backKey = () => cfg.backKey === "grave" ? ["`", "Backquote", 192] : ["Escape", "Escape", 27];
  let prev = [], last = performance.now(), forceCursor = false, waiting = null, padId = "";
  let cx = innerWidth / 2, cy = innerHeight / 2, shift = false;

  const family = () => cfg.style !== "auto" ? cfg.style :
    /054c|dualshock|dualsense|playstation/i.test(padId) ? "ps" :
    /057e|pro controller|joy-?con|nintendo/i.test(padId) ? "switch" : "xbox";
  const label = i => i < 0 ? "none" : (NAMES[family()][i] || "Button " + i);

  // ---------- pixel font (5x7, five column bytes per character, from ASCII 32) ----------
  const FONT = ("0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649552250 0005030000 001C224100 0041221C00 " +
    "14083E0814 08083E0808 0050300000 0808080808 0060600000 2010080402 3E5149453E 00427F4000 4261514946 2141454B31 " +
    "1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0056360000 0814224100 1414141414 " +
    "0041221408 0201510906 324979413E 7E1111117E 7F49494936 3E41414122 7F4141221C 7F49494941 7F09090901 3E4149497A " +
    "7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E " +
    "7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543 007F414100 " +
    "0204081020 0041417F00 0402010204 4040404040 0001020400 2054545478 7F48444438 3844444420 384444487F 3854545418 " +
    "087E090102 0C5252523E 7F08040478 00447D4000 2040443D00 7F10284400 00417F4000 7C04180478 7C08040478 3844444438 " +
    "7C14141408 081414187C 7C08040408 4854545420 043F444020 3C4040207C 1C2040201C 3C4030403C 4428102844 0C5050503C 4464544C44 " +
    "0008364100 00007F0000 0041360800 1008081008").split(" ");

  // draws Minecraft-style white text with a dark drop shadow
  function pix(text, scale) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, text.length * 6); c.height = 8;
    const g = c.getContext("2d");
    [["#383838", 1], ["#fff", 0]].forEach(([colour, o]) => {
      g.fillStyle = colour;
      [...text].forEach((ch, i) => {
        const hex = FONT[ch.charCodeAt(0) - 32] || FONT[31];
        for (let x = 0; x < 5; x++) {
          const bits = parseInt(hex.substr(x * 2, 2), 16);
          for (let y = 0; y < 7; y++) if (bits >> y & 1) g.fillRect(i * 6 + x + o, y + o, 1, 1);
        }
      });
    });
    c.style.cssText = "image-rendering:pixelated;vertical-align:middle;pointer-events:none;width:" +
      c.width * scale + "px;height:" + c.height * scale + "px";
    return c;
  }

  // grey stone texture like the menu buttons
  function stone() {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 16;
    const g = c.getContext("2d");
    let seed = 7;
    for (let x = 0; x < 64; x++) for (let y = 0; y < 16; y++) {
      seed = (seed * 75 + 74) % 65537;
      const v = 104 + (seed % 17);
      g.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
      g.fillRect(x, y, 1, 1);
    }
    return c.toDataURL();
  }
  const style = document.createElement("style");
  style.textContent = ".mcb{background:url(" + stone() + ");background-size:128px 32px;image-rendering:pixelated;border:2px solid #000;border-radius:0;" +
    "box-shadow:inset 2px 2px 0 #aaa,inset -2px -4px 0 #555;padding:7px 10px 9px;margin:2px;cursor:pointer;line-height:0}" +
    ".mcb:hover,.mcb.over{background-color:#7d87be;background-blend-mode:multiply;border-color:#fff}";

  // ---------- overlay ----------
  function el(tag, css, text, onclick) {
    const e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (tag === "button") { e.className = "mcb"; e.setAttribute("aria-label", text); e.append(pix(text, 2)); }
    else if (text) e.append(pix(text, 2));
    if (onclick) e.addEventListener("click", onclick);
    return e;
  }
  const BTN = "";
  const root = el("div", "position:fixed;left:0;top:0;z-index:2147483646;font:14px monospace;color:#fff");
  const home = el("button", "position:fixed;box-sizing:border-box;padding:0;margin:0;display:none", "Controller Settings", () => openPanel(true));
  const panel = el("div", "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,92vw);max-height:90vh;overflow:auto;background:rgba(16,16,16,.92);border:3px solid #000;padding:12px;display:none");
  const osk = el("div", "position:fixed;left:50%;bottom:8px;transform:translateX(-50%);width:max-content;max-width:96vw;background:#222;border:3px solid #000;padding:6px;text-align:center;display:none");
  const dot = el("div", "position:fixed;width:12px;height:12px;margin:-6px;background:#fff;border:2px solid #000;z-index:2147483647;pointer-events:none;display:none");
  root.append(style, home, panel, osk);
  // stop clicks on our menus reaching the game
  ["mousedown", "mouseup", "click", "wheel", "touchstart", "touchend"].forEach(t => root.addEventListener(t, e => e.stopPropagation()));

  function openPanel(open) {
    panel.style.display = open ? "block" : "none";
    waiting = null;
    if (open) { releaseAll(); osk.style.display = "none"; if (document.exitPointerLock) document.exitPointerLock(); draw(); }
  }

  function row(text, ...controls) {
    const r = el("div", "display:flex;justify-content:space-between;align-items:center;margin:2px 0");
    const right = el("div");
    right.append(...controls);
    r.append(el("span", "", text), right);
    return r;
  }

  function draw() {
    const p = profile();
    const b = (text, fn) => el("button", BTN, text, () => { fn(); save(); draw(); });
    const stepper = (text, key, step, min, max) => row(text + ": " + p[key],
      b("-", () => p[key] = Math.max(min, +(p[key] - step).toFixed(2))),
      b("+", () => p[key] = Math.min(max, +(p[key] + step).toFixed(2))));
    const scroll = panel.scrollTop;
    panel.textContent = "";
    panel.append(
      row("Mod version 5"),
      row("CONTROLLER SETTINGS", b("Close", () => setTimeout(() => openPanel(false)))),
      row("Profile: " + p.name,
        b("Next", () => cfg.current = (cfg.current + 1) % cfg.profiles.length),
        b("New", () => { cfg.profiles.push(newProfile("Profile " + (cfg.profiles.length + 1))); cfg.current = cfg.profiles.length - 1; }),
        b("Rename", () => { const n = prompt("Profile name", p.name); if (n) p.name = n.slice(0, 20); }),
        b("Delete", () => { if (cfg.profiles.length > 1) { cfg.profiles.splice(cfg.current, 1); cfg.current = 0; } })),
      row("On-screen keyboard", b(cfg.osk ? "ON" : "OFF", () => cfg.osk = !cfg.osk)),
      row("Back button sends", b(cfg.backKey === "grave" ? "` key" : "Esc", () => cfg.backKey = cfg.backKey === "grave" ? "esc" : "grave")),
      row("Last pressed: " + lastPressed),
      row("Button names", b(cfg.style, () => cfg.style = { auto: "xbox", xbox: "ps", ps: "switch", switch: "auto" }[cfg.style])),
      row("PlayStation touchpad", b(touchStatus, connectTouchpad)),
      row("Screen: " + String(screenName()).split(".").pop().slice(0, 24)),
      stepper("Look speed", "look", 100, 200, 2500),
      stepper("Cursor speed", "cursor", 100, 200, 2000),
      stepper("Stick deadzone", "dead", 0.05, 0.05, 0.5),
      row("Invert look", b(p.invertY ? "ON" : "OFF", () => p.invertY = !p.invertY)),
      el("div", "margin:8px 0 4px", "Click an action, then press a button"),
      ...ACTIONS.map(a => row(a[1], b(waiting === a[0] ? "Press..." : label(p.binds[a[0]]), () => waiting = a[0]))),
      b("Reset this profile", () => cfg.profiles[cfg.current] = newProfile(p.name))
    );
    panel.scrollTop = scroll;
  }

  // ---------- input to the game ----------
  const target = () => document.pointerLockElement || document.querySelector("canvas") || document.body;

  function sendKey(type, info) {
    const [k, code, num] = info;
    const e = new KeyboardEvent(type, { key: k, code, shiftKey: shift && k.length === 1, bubbles: true, cancelable: true });
    Object.defineProperty(e, "keyCode", { get: () => num });
    Object.defineProperty(e, "which", { get: () => num });
    target().dispatchEvent(e);
  }
  function key(name, info, down) {
    if (!!held[name] === down) return;
    held[name] = down ? info : null;
    sendKey(down ? "keydown" : "keyup", info);
  }
  function mouse(type, button, dx, dy) {
    target().dispatchEvent(new MouseEvent(type, {
      bubbles: true, cancelable: true, button: button || 0,
      clientX: cx, clientY: cy, screenX: cx, screenY: cy,
      buttons: (held.mouse0 ? 1 : 0) | (held.mouse2 ? 2 : 0), movementX: dx || 0, movementY: dy || 0
    }));
  }
  function click(button, down) {
    const name = "mouse" + button;
    if (!!held[name] === down) return;
    held[name] = down;
    mouse(down ? "mousedown" : "mouseup", button);
  }
  function wheel(dir) {
    target().dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 100 * dir, clientX: cx, clientY: cy }));
  }
  function releaseAll() {
    Object.keys(held).forEach(n => {
      if (!held[n]) return;
      if (n.startsWith("mouse")) click(+n.slice(5), false); else key(n, held[n], false);
    });
  }

  // ---------- on-screen keyboard ----------
  function type(k, code, num) {
    const t = target();
    const make = (kind, keyCode, charCode) => {
      const e = new KeyboardEvent(kind, { key: k, code, shiftKey: shift, bubbles: true, cancelable: true });
      Object.defineProperty(e, "keyCode", { get: () => keyCode });
      Object.defineProperty(e, "which", { get: () => keyCode });
      Object.defineProperty(e, "charCode", { get: () => charCode });
      return e;
    };
    // a real browser only sends keypress if the game did not cancel keydown
    const free = t.dispatchEvent(make("keydown", num, 0));
    if (free && (k.length === 1 || k === "Enter")) {
      const ch = k === "Enter" ? 13 : k.charCodeAt(0);
      t.dispatchEvent(make("keypress", ch, ch));
    }
    t.dispatchEvent(make("keyup", num, 0));
  }
  function moveOsk(x, y) {
    osk.style.left = Math.max(0, Math.min(innerWidth - osk.offsetWidth, x)) + "px";
    osk.style.top = Math.max(0, Math.min(innerHeight - osk.offsetHeight, y)) + "px";
    osk.style.bottom = "auto";
    osk.style.transform = "none";
  }
  function grab(x, y) {
    const r = osk.getBoundingClientRect();
    drag = { x: x - r.left, y: y - r.top };
  }
  function drawOsk() {
    osk.textContent = "";
    const bar = el("div", "cursor:move;touch-action:none;background:#555;border:2px solid #000;padding:5px;margin:0 0 4px", "= drag to move =");
    bar.dataset.bar = "1";
    bar.addEventListener("pointerdown", e => { e.preventDefault(); grab(e.clientX, e.clientY); bar.setPointerCapture(e.pointerId); });
    bar.addEventListener("pointermove", e => { if (drag && bar.hasPointerCapture(e.pointerId)) moveOsk(e.clientX - drag.x, e.clientY - drag.y); });
    bar.addEventListener("pointerup", () => drag = null);
    osk.append(bar);
    ["1234567890-", "qwertyuiop", "asdfghjkl'", "zxcvbnm,./?!"].forEach(line => {
      const r = el("div");
      for (let c of line) {
        if (shift) c = c.toUpperCase();
        const u = c.toUpperCase();
        const code = /[A-Z]/.test(u) ? "Key" + u : /\d/.test(c) ? "Digit" + c : "";
        const num = code ? u.charCodeAt(0) : ({ "-": 189, "'": 222, ",": 188, ".": 190, "/": 191, "?": 191, "!": 49 })[c];
        r.append(el("button", "min-width:34px", c, () => type(c, code, num)));
      }
      osk.append(r);
    });
    const r = el("div");
    r.append(
      el("button", BTN, shift ? "SHIFT" : "shift", () => { shift = !shift; drawOsk(); }),
      el("button", "min-width:140px", "space", () => type(" ", "Space", 32)),
      el("button", BTN, "delete", () => type("Backspace", "Backspace", 8)),
      el("button", BTN, "enter", () => { type("Enter", "Enter", 13); osk.style.display = "none"; }),
      el("button", BTN, "close", () => osk.style.display = "none"));
    osk.append(r);
  }
  drawOsk();

  // ---------- which menu is open ----------
  // returns a screen name, "none" in the world, or null if this build can't tell us
  function modScreen() {
    const api = window.ModAPI;
    if (!api) return null;
    try {
      const mc = api.mcinstance;
      if (mc && "$currentScreen" in mc) {
        const s = mc.$currentScreen;
        if (!s) return "none";
        const meta = s.constructor && s.constructor.$meta;
        if (meta && meta.name) return meta.name;
      }
      if (typeof api.currentScreen === "function") return String(api.currentScreen() || "none");
    } catch (e) {}
    return null;
  }
  let seen = { name: null, field: false, x: 0, y: 0, u: 1 }, lastScan = 0;
  const copy = document.createElement("canvas");

  function scan() {
    const src = Array.from(document.querySelectorAll("canvas")).filter(c => !root.contains(c))
      .sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
    if (!src || !src.width || document.pointerLockElement) return { name: "none", field: false };
    const W = copy.width = src.width, H = copy.height = src.height;
    const g = copy.getContext("2d", { willReadFrequently: true });
    g.drawImage(src, 0, 0);
    const d = g.getImageData(0, 0, W, H).data;
    const at = (x, y) => { const i = (Math.floor(y) * W + Math.floor(x)) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    const black = (x, y) => Math.max(...at(x, y)) < 30;
    const face = (x, y) => { const m = Math.max(...at(x, y)); return m > 40 && m < 225; };

    // does a menu button (w by 20 GUI pixels) start at x, y?
    function button(x, y, w, u) {
      if (y < 0 || y + 20 * u >= H || x < 0 || x + w * u >= W) return false;
      let good = 0, total = 0;
      for (const f of [0.04, 0.25, 0.75, 0.96]) {
        const px = x + w * u * f;
        good += black(px, y + u / 2) + black(px, y + 19.5 * u) + face(px, y + 2 * u);
        total += 3;
      }
      good += black(x + u / 2, y + 10 * u) + black(x + (w - 0.5) * u, y + 10 * u);
      return good >= (total + 2) * 0.85;
    }

    const found = { name: "unknown", field: false };
    const mid = W / 2;
    search: for (let u = 6; u >= 1; u--) {
      const left = mid - 100 * u;
      if (left < 0) continue;
      for (let y = 1; y < H - 20 * u; y++) {
        if (!black(mid, y) || black(mid, y - 1) || !button(left, y, 200, u)) continue;
        const halves = dy => button(left, y + dy * u, 98, u) && button(mid + 2 * u, y + dy * u, 98, u);
        let name = null, below = 0;
        if (button(left, y + 24 * u, 200, u) && halves(84)) { name = "GuiMainMenu"; below = 108; }
        else if (button(left, y + 96 * u, 200, u) && (halves(72) || halves(24))) { name = "GuiIngameMenu"; below = 120; }
        if (name) {
          Object.assign(found, { name, x: left, y: y + below * u, u });
          break search;
        }
      }
    }

    // a text box: light grey outline with black inside
    const grey = (x, y) => at(x, y).every(v => v > 154 && v < 166);
    for (const col of [0.5, 0.58, 0.42]) {
      const x = Math.floor(W * col);
      for (let y = 0; y < H - 8 && !found.field; y++) {
        if (!grey(x, y) || !black(x, y + 7)) continue;
        let run = 0;
        for (let i = -90; i <= 90; i += 6) if (x + i >= 0 && x + i < W && grey(x + i, y)) run++;
        if (run >= 28) found.field = true;
      }
    }
    return found;
  }

  // an EaglerForge build can tell us directly; otherwise look at the picture
  function screenName() {
    const known = modScreen();
    if (known !== null) return known;
    if (performance.now() - lastScan > 300) {
      lastScan = performance.now();
      try { seen = scan(); } catch (e) { seen = { name: null, field: false }; }
    }
    return seen.name;
  }

  const isMain = n => /MainMenu|^title|main_?menu/i.test(n || "");
  const isPause = n => /IngameMenu|ingame_?menu|pause/i.test(n || "");
  const isTyping = n => /chat|CreateWorld|AddServer|ServerAddress|EditProfile|profile|DirectConnect|RenameWorld|EditSign|ScreenBook/i.test(n || "");

  // ---------- PlayStation touchpad (WebHID, Chrome and Edge) ----------
  let touchStatus = "Connect", finger = null;
  async function connectTouchpad() {
    if (!navigator.hid) { touchStatus = "Not supported"; return draw(); }
    try {
      const devices = await navigator.hid.requestDevice({ filters: [{ vendorId: 0x054c }] });
      if (devices[0]) await useTouchpad(devices[0]);
    } catch (e) { touchStatus = "Failed"; }
    draw();
  }
  async function useTouchpad(dev) {
    const sense = dev.productId === 0x0ce6 || dev.productId === 0x0df2;
    if (!dev.opened) await dev.open();
    // over Bluetooth this switches on the full reports that include the touchpad
    try { await dev.receiveFeatureReport(sense ? 0x05 : 0x02); } catch (e) {}
    dev.addEventListener("inputreport", e => {
      const d = e.data;
      let at = -1;
      if (e.reportId === 0x01 && d.byteLength >= 60) at = sense ? 32 : 34;
      else if (sense && e.reportId === 0x31) at = 33;
      else if (!sense && e.reportId === 0x11) at = 36;
      if (at < 0 || d.byteLength < at + 4) return;
      if (d.getUint8(at) & 0x80) { finger = null; return; }
      const x = d.getUint8(at + 1) | (d.getUint8(at + 2) & 0x0f) << 8;
      const y = d.getUint8(at + 2) >> 4 | d.getUint8(at + 3) << 4;
      if (finger && (!document.pointerLockElement || forceCursor)) moveCursor((x - finger.x) * 0.8, (y - finger.y) * 0.8);
      finger = { x, y };
    });
    touchStatus = "Connected";
  }
  if (navigator.hid) navigator.hid.getDevices().then(all => {
    const dev = all.find(x => x.vendorId === 0x054c);
    if (dev) return useTouchpad(dev);
  }).catch(() => {});

  function moveCursor(dx, dy) {
    cx = Math.max(0, Math.min(innerWidth - 1, cx + dx));
    cy = Math.max(0, Math.min(innerHeight - 1, cy + dy));
    dot.style.left = cx + "px";
    dot.style.top = cy + "px";
    mouse("mousemove", 0, dx, dy);
  }

  // ---------- D-pad menu navigation ----------
  let inContainer = false, repeatAt = 0;

  // inside our own settings and keyboard: jump to the nearest button that way
  function jump(box, dx, dy) {
    let best = null, score = Infinity;
    box.querySelectorAll("button").forEach(btn => {
      const r = btn.getBoundingClientRect();
      const x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
      const along = x * dx + y * dy, across = Math.abs(x * dy) + Math.abs(y * dx);
      if (along > 6 && along + across * 3 < score) { best = btn; score = along + across * 3; }
    });
    if (!best) return;
    best.scrollIntoView({ block: "nearest" });
    const r = best.getBoundingClientRect();
    moveCursor(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
  }

  // in game menus: step one slot (inventories) or one button (other menus)
  function step(dx, dy) {
    if (panel.style.display !== "none") return jump(panel, dx, dy);
    if (osk.style.display !== "none") return jump(osk, dx, dy);
    const r = window.devicePixelRatio || 1;
    let g = 1;
    while (innerWidth * r / (g + 1) >= 320 && innerHeight * r / (g + 1) >= 240) g++;
    const name = screenName();
    const slots = /Inventory|Crafting|Chest|Furnace|Container|Creative|Brewing|Enchant|Anvil|Merchant|Hopper|Dispenser|Beacon/i.test(name || "") ||
      (inContainer && !isMain(name) && !isPause(name));
    moveCursor(dx * (slots ? 18 : 102) * g / r, dy * (slots ? 18 : 24) * g / r);
  }

  // ---------- home screen button ----------
  function placeHome() {
    const name = screenName();
    const show = (isMain(name) || isPause(name)) && panel.style.display === "none";
    home.style.display = show ? "block" : "none";
    if (!show) return;
    const r = window.devicePixelRatio || 1;
    let left, top, u;
    if (modScreen() === null) {
      const c = Array.from(document.querySelectorAll("canvas")).filter(c => !root.contains(c))
        .sort((a, b) => b.clientWidth - a.clientWidth)[0];
      const box = c.getBoundingClientRect(), k = box.width / c.width;
      u = seen.u * k; left = box.left + seen.x * k; top = box.top + seen.y * k;
    } else {
      const W = innerWidth * r, H = innerHeight * r;
      let g = 1;
      while (W / (g + 1) >= 320 && H / (g + 1) >= 240) g++;
      u = g / r; left = (innerWidth - 200 * u) / 2;
      top = (Math.ceil(H / g) / 4 + (isMain(name) ? 156 : 128)) * u;
    }
    Object.assign(home.style, { left: left + "px", top: top + "px", width: 200 * u + "px", height: 20 * u + "px" });
    if (home.dataset.u !== String(u)) { home.dataset.u = u; home.textContent = ""; home.append(pix("Controller Settings", u)); }
  }

  const showOsk = on => osk.style.display = on && cfg.osk ? "block" : "none";
  addEventListener("keydown", e => {
    if (e.code === "F8") openPanel(panel.style.display === "none");
    if (e.code === "F9") showOsk(osk.style.display === "none");
  });
  let wasTyping = false, hover = null;

  // ---------- main loop ----------
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!document.body || !isEagler()) return;
    // in fullscreen only children of the fullscreen element are visible
    const fs = document.fullscreenElement;
    const host = fs && fs.tagName !== "CANVAS" ? fs : document.body;
    if (root.parentNode !== host) host.append(root, dot);
    placeHome();
    const typing = modScreen() !== null ? isTyping(modScreen()) : !!seen.field;
    if (typing !== wasTyping) { wasTyping = typing; showOsk(typing); }

    const pads = Array.from(navigator.getGamepads()).filter(Boolean);
    const pad = pads.find(g => g.mapping === "standard") || pads[0];
    if (!pad || !document.hasFocus()) { releaseAll(); dot.style.display = "none"; prev = []; return; }
    padId = pad.id || "";

    const p = profile();
    const b = pad.buttons.map(x => x.pressed || x.value > 0.3);
    if (pad.mapping !== "standard") {
      const ax = pad.axes;
      let x = 0, y = 0;
      if (ax.length > 9 && Math.abs(ax[9]) <= 1.01) {
        // single "hat" axis: eight directions from -1 (up) clockwise to 1
        const dir = Math.round((ax[9] + 1) * 3.5);
        x = [0, 1, 1, 1, 0, -1, -1, -1][dir]; y = [-1, -1, 0, 1, 1, 1, 0, -1][dir];
      } else if (ax.length === 8) { x = Math.round(ax[6]); y = Math.round(ax[7]); }
      [y < 0, y > 0, x < 0, x > 0].forEach((v, i) => b[12 + i] = !!b[12 + i] || v);
    }
    const tapped = i => b[i] && !prev[i];
    const on = id => !!b[p.binds[id]];
    const tap = id => tapped(p.binds[id]);
    const axis = v => Math.abs(v || 0) < p.dead ? 0 : (v - Math.sign(v) * p.dead) / (1 - p.dead);
    // the Switch 2 Pro can show up unmapped, with the right stick on axes 3 and 5
    const raw2 = !pad.mapping && /2069/.test(padId);
    const lx = axis(pad.axes[0]), ly = axis(pad.axes[1]), rx = axis(pad.axes[raw2 ? 3 : 2]), ry = axis(pad.axes[raw2 ? 5 : 3]);

    const fresh = b.findIndex((v, n) => v && !prev[n]);
    if (fresh >= 0) lastPressed = label(fresh) + " (" + fresh + ")";

    if (waiting) {
      const i = b.findIndex((v, n) => v && !prev[n]);
      if (i >= 0) {
        // swap, so two actions never share a button
        const menu = id => id.startsWith("menu");
        const other = ACTIONS.find(a => menu(a[0]) === menu(waiting) && p.binds[a[0]] === i);
        if (other) p.binds[other[0]] = p.binds[waiting];
        p.binds[waiting] = i;
        waiting = null; save(); draw();
      }
      prev = b;
      return;
    }

    if (tap("cursorMode")) forceCursor = !forceCursor;
    if (tap("keyboard")) showOsk(osk.style.display === "none");
    if (!cfg.osk) osk.style.display = "none";
    if ((b[10] && tapped(11)) || (b[11] && tapped(10))) openPanel(true);
    const chatOpened = tap("chat") && document.pointerLockElement;

    const overlay = panel.style.display !== "none" || osk.style.display !== "none";
    const inMenu = overlay || forceCursor || !document.pointerLockElement;
    dot.style.display = inMenu ? "block" : "none";

    if (inMenu) {
      const mx = (lx || rx) * p.cursor * dt, my = (ly || ry) * p.cursor * dt;
      dot.style.left = cx + "px";
      dot.style.top = cy + "px";
      if (mx || my) moveCursor(mx, my);

      // D-pad: one step per press, repeating while held
      const dpad = [[12, 0, -1], [13, 0, 1], [14, -1, 0], [15, 1, 0]].find(d => b[d[0]]);
      if (dpad && (tapped(dpad[0]) || now >= repeatAt)) {
        repeatAt = now + (tapped(dpad[0]) ? 350 : 130);
        step(dpad[1], dpad[2]);
      }

      // the click button presses our own buttons first, otherwise the game
      const under = document.elementFromPoint(cx, cy);
      const mine = under && root.contains(under);
      const button = mine && under.closest("button");
      if (hover !== button) {
        if (hover) hover.classList.remove("over");
        if (button) button.classList.add("over");
        hover = button;
      }
      const pressed = tap("menuClick") || tapped(17);
      if (button && pressed) button.click();
      // hold the click button on the keyboard's top bar to carry it around
      if (pressed && mine && under.dataset.bar) grab(cx, cy);
      if (drag && (on("menuClick") || b[17])) moveOsk(cx - drag.x, cy - drag.y);
      else if (tapped(p.binds.menuClick) === false && !on("menuClick") && prev[p.binds.menuClick]) drag = null;
      if (panel.style.display !== "none") {
        releaseAll();
        if (ry) panel.scrollTop += ry * 600 * dt;
        if (tap("menuBack")) openPanel(false);
      } else {
        Object.keys(held).forEach(n => {
          if (held[n] && !["esc", "inv", "sneak", "mouse0", "mouse2"].includes(n)) key(n, held[n], false);
        });
        // Shift goes down before the click so the game sees a shift-click
        key("sneak", ["Shift", "ShiftLeft", 16], on("menuShift"));
        click(0, (on("menuClick") || on("menuShift") || !!b[17]) && !mine && !drag);
        click(2, (on("menuSplit") || on("use")) && !mine);
        key("inv", ["e", "KeyE", 69], on("inv") && !overlay && p.binds.inv !== p.binds.menuShift);
        key("esc", backKey(), on("esc") || (on("menuBack") && !overlay));
        if (tap("menuBack") && osk.style.display !== "none") osk.style.display = "none";
      }
    } else {
      if (tap("inv") || tap("use")) inContainer = true;
      if (tap("esc")) inContainer = false;
      const move = { w: ly < 0, s: ly > 0, a: lx < 0, d: lx > 0 };
      for (const n in move) key(n, MOVE[n], move[n]);
      ACTIONS.filter(a => a[3]).forEach(a => key(a[0], a[0] === "esc" ? backKey() : a[3], on(a[0])));
      click(1, on("pick"));
      if (rx || ry) mouse("mousemove", 0, rx * Math.abs(rx) * p.look * dt, ry * Math.abs(ry) * p.look * dt * (p.invertY ? -1 : 1));
      click(0, on("attack"));
      click(2, on("use"));
      if (tap("prevSlot")) wheel(-1);
      if (tap("nextSlot")) wheel(1);
    }
    if (chatOpened) showOsk(true);
    prev = b;
  }
  requestAnimationFrame(frame);
  console.log("[Controller mod] loaded");
})();
