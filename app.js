"use strict";
const el = (id) => document.getElementById(id);
const types = {
  Graph: "⌁",
  Gauge: "◴",
  Joystick: "✥",
  Slider: "☷",
  Switch: "◉",
  Button: "⊙",
  Value: "123",
  Text: "T",
};
const widget = (
  type,
  label = type,
  key = type.toLowerCase(),
  unit = "",
  w = 2,
  h = 2,
) => ({ type, label, key, unit, w, h });
const project = (name, items = []) => ({
  name,
  items,
  html: '<button onclick="this.textContent=Date.now()">Show timestamp</button>',
});
const defaults = [
  project("Rover control", [
    widget("Graph", "Motor speed", "rpm", "rpm", 4),
    widget("Gauge", "Battery", "battery", "%"),
    widget("Joystick", "Drive", "drive"),
    widget("Slider", "Throttle", "speed", "%"),
    widget("Switch", "Headlights", "lights"),
    widget("Button", "Horn", "horn", "", 2, 1),
    widget("Value", "Temperature", "temp", "°C", 2, 1),
    widget("Value", "Signal", "rssi", "dBm", 2, 1),
  ]),
  project("Greenhouse", [
    widget("Graph", "Air temperature", "temp", "°C", 4),
    widget("Gauge", "Humidity", "humidity", "%"),
    widget("Switch", "Fan", "fan"),
    widget("Switch", "Lamp", "lamp"),
  ]),
];
let projects = JSON.parse(localStorage.getItem("pf2") || "null") || defaults,
  index = 0,
  selected = 0,
  running = false,
  socket,
  history = [],
  values = {},
  series = {},
  release = null;
const board = () => projects[index],
  items = () => board().items;
function save() {
  try {
    localStorage.setItem("pf2", JSON.stringify(projects));
  } catch {
    alert("Storage full. Export your dashboard.");
  }
}
function change(fn) {
  history.push(JSON.stringify(board()));
  if (history.length > 40) history.shift();
  fn();
  save();
  render();
}
function modal(title, body, submit, verb = "Save") {
  el("heading").textContent = title;
  el("fields").innerHTML = body;
  el("actions").innerHTML = submit
    ? '<button class="green">' + verb + "</button>"
    : "";
  el("form").onsubmit = (e) => {
    e.preventDefault();
    if (submit && submit() !== false) dlg.close();
  };
  dlg.showModal();
}
function field(label, id, value, extra = "") {
  const l = document.createElement("label");
  l.textContent = label;
  l.insertAdjacentHTML(
    "beforeend",
    '<input required id="' + id + '" ' + extra + ">",
  );
  el("fields").append(l);
  el(id).value = value;
}
function nameDialog(create) {
  modal(create ? "New dashboard" : "Rename dashboard", "", () => {
    const n = el("titleInput").value.trim();
    if (!n) return false;
    if (create) {
      projects.push(project(n));
      switchBoard(projects.length - 1);
      save();
    } else change(() => (board().name = n));
  });
  field("Name", "titleInput", create ? "" : board().name, "maxlength=48");
}
el("add").onclick = () => nameDialog(true);
el("rename").onclick = () => nameDialog(false);
function reset() {
  release?.();
  values = Object.create(null);
  series = Object.create(null);
}
function switchBoard(i) {
  reset();
  index = i;
  selected = 0;
  history = [];
  render();
}
el("boards").onchange = (e) => switchBoard(+e.target.value);
el("undo").onclick = () => {
  if (history.length) {
    projects[index] = JSON.parse(history.pop());
    selected = 0;
    save();
    render();
  }
};
function unique(k) {
  let n = 1;
  while (items().some((x) => x.key === k + n)) n++;
  return k + n;
}
for (const [type, icon] of Object.entries(types)) {
  const btn = document.createElement("button");
  btn.innerHTML = "<i>" + icon + "</i>" + type;
  btn.onclick = () => {
    change(() => {
      selected =
        items().push(widget(type, type, unique(type.toLowerCase()))) - 1;
    });
    el("grid").lastChild.scrollIntoView({ block: "nearest" });
  };
  palette.append(btn);
}
function properties() {
  const x = items()[selected];
  if (!x) return;
  modal(x.type + " properties", "", () => {
    const key = el("channel").value;
    if (items().some((y) => x !== y && y.key === key)) {
      alert("Channel already used");
      return false;
    }
    change(() =>
      Object.assign(x, {
        key,
        label: el("caption").value,
        unit: el("unit").value,
        w: +el("width").value,
        h: +el("height").value,
      }),
    );
  });
  field("Label", "caption", x.label, "maxlength=60");
  field("Channel", "channel", x.key, 'pattern="[a-zA-Z][a-zA-Z0-9_]{0,31}"');
  field("Unit", "unit", x.unit, "maxlength=12");
  el("unit").required = false;
  field("Width · 1–6 columns", "width", x.w, "type=number min=1 max=6");
  field("Height · 1–4 rows", "height", x.h, "type=number min=1 max=4");
  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Delete";
  remove.onclick = () => {
    dlg.close();
    change(() => {
      items().splice(selected, 1);
      selected = 0;
    });
  };
  actions.append(remove);
}
el("edit").onclick = properties;
function drag(a, i, e) {
  if (e.button !== 0) return;
  const r = a.getBoundingClientRect(),
    resize = r.right - e.clientX < 28 && r.bottom - e.clientY < 28;
  a.setPointerCapture(e.pointerId);
  a.classList.add("moving");
  a.onpointercancel = () => {
    a.classList.remove("moving");
    a.onpointerup = null;
  };
  a.onpointerup = (end) => {
    a.onpointercancel();
    selected = i;
    const dx = end.clientX - e.clientX,
      dy = end.clientY - e.clientY;
    if (Math.hypot(dx, dy) < 6) {
      render();
      properties();
      return;
    }
    const target = document
      .elementFromPoint(end.clientX, end.clientY)
      ?.closest("article");
    const j = [...grid.children].indexOf(target),
      x = items()[i];
    if (resize)
      change(() => {
        x.w = Math.max(
          1,
          Math.min(6, x.w + Math.round((dx * 6) / grid.clientWidth)),
        );
        x.h = Math.max(1, Math.min(4, x.h + Math.round(dy / 110)));
      });
    else if (j >= 0 && j !== i)
      change(() => items().splice(j, 0, items().splice(i, 1)[0]));
    else render();
  };
}
function send(key, value) {
  if (socket && socket.readyState !== 1) return;
  if (socket) socket.send(JSON.stringify({ key, value }));
  values[key] = value;
  paint();
}
function hold(node, e, update, stop) {
  if (release || e.button !== 0) return;
  node.setPointerCapture(e.pointerId);
  update(e);
  node.onpointermove = (p) => {
    if (p.pointerId === e.pointerId) update(p);
  };
  release = () => {
    release = null;
    node.onpointermove =
      node.onlostpointercapture =
      node.onpointerup =
      node.onpointercancel =
        null;
    stop();
  };
  node.onlostpointercapture =
    node.onpointerup =
    node.onpointercancel =
      (p) => {
        if (p.pointerId === e.pointerId) release?.();
      };
}
window.addEventListener("blur", () => release?.());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) release?.();
});
function render() {
  document.body.className = running ? "run" : "editing";
  el("mode").textContent = running ? "◼︎ Edit" : "▷ Run";
  el("context").textContent = running ? "CONTROL" : "EDITOR";
  el("add").hidden = running;
  el("undo").disabled = !history.length;
  el("edit").disabled = !items()[selected];
  el("boards").replaceChildren(
    ...projects.map((p, i) => new Option(p.name, i, false, i === index)),
  );
  nameplate.textContent = board().name;
  hint.textContent = running
    ? socket
      ? ""
      : "Demo mode · Controls stay in this browser."
    : "Tap to edit · Drag onto another widget to reorder · Drag a corner to resize";
  grid.replaceChildren();
  items().forEach((x, i) => {
    const a = document.createElement("article");
    a.className =
      (selected === i && !running ? "chosen " : "") + (x.w > 2 ? "wide" : "");
    a.style.setProperty("--w", x.w);
    a.style.setProperty("--h", x.h);
    const label = document.createElement("label"),
      k = document.createElement("small");
    k.textContent = x.key;
    label.append(k, x.label);
    const d = document.createElement("div");
    a.append(label, d);
    grid.append(a);
    if (!running) a.onpointerdown = (e) => drag(a, i, e);
    const key = x.key,
      emit = (v) => send(key, v);
    switch (x.type) {
      case "Joystick":
        d.innerHTML = '<figure class="pad"><span></span></figure>';
        const pad = d.firstChild;
        pad.onpointerdown = (e) =>
          hold(
            pad,
            e,
            (p) => {
              const r = pad.getBoundingClientRect(),
                dx = (p.clientX - r.left - r.width / 2) / (r.width * 0.31),
                dy = (p.clientY - r.top - r.height / 2) / (r.height * 0.31),
                m = Math.max(1, Math.hypot(dx, dy));
              pad.firstChild.style.transform =
                "translate(" + (dx / m) * 84 + "%," + (dy / m) * 84 + "%)";
              emit({
                x: Math.round((dx / m) * 100),
                y: Math.round((-dy / m) * 100),
              });
            },
            () => {
              pad.firstChild.style.transform = "";
              emit({ x: 0, y: 0 });
            },
          );
        break;
      case "Button":
      case "Switch":
        d.innerHTML = "<button></button>";
        if (x.type === "Switch")
          d.firstChild.onclick = () => emit(!values[key]);
        else
          d.firstChild.onpointerdown = (e) =>
            hold(
              d.firstChild,
              e,
              () => emit(true),
              () => emit(false),
            );
        break;
      case "Slider":
        d.innerHTML = "<output></output><input type=range min=0 max=100>";
        d.lastChild.oninput = (e) => emit(+e.target.value);
        break;
      case "Graph":
      case "Gauge":
        d.innerHTML = "<output></output><canvas></canvas>";
        break;
      default:
        d.innerHTML = "<output></output>";
    }
  });
  paint();
}
function draw(c, x, v) {
  const w = c.clientWidth,
    h = c.clientHeight;
  if (!w || !h) return;
  c.width = w * 2;
  c.height = h * 2;
  const g = c.getContext("2d");
  g.scale(2, 2);
  g.lineCap = "round";
  if (x.type === "Gauge") {
    const r = Math.min(w * 0.44, h * 0.84);
    for (const [portion, color] of [
      [1, "#363d43"],
      [Math.min(1, Math.max(0, v / 100)), "#c0f56a"],
    ]) {
      g.beginPath();
      g.strokeStyle = color;
      g.lineWidth = r * 0.16;
      g.arc(w / 2, h * 0.94, r, Math.PI, Math.PI * (1 + portion));
      g.stroke();
    }
    return;
  }
  const data = series[x.key] || [],
    lo = Math.min(...data),
    range = Math.max(1, Math.max(...data) - lo);
  g.strokeStyle = "#363d43";
  for (let i = 1; i < 5; i++)
    ((g.fillStyle = "#343940"), g.fillRect(0, (h * i) / 5, w, 1));
  if (!data.length) return;
  g.beginPath();
  data.forEach((n, i) =>
    g.lineTo((i * w) / 59, h * 0.88 - ((n - lo) * h * 0.76) / range),
  );
  g.strokeStyle = "#77dfd6";
  g.lineWidth = 2;
  g.stroke();
  g.lineTo(((data.length - 1) * w) / 59, h);
  g.lineTo(0, h);
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#65eed950");
  grad.addColorStop(1, "#65eed900");
  g.fillStyle = grad;
  g.fill();
}
function paint() {
  items().forEach((x, i) => {
    const d = grid.children[i].lastChild,
      v = values[x.key],
      out = d.querySelector("output"),
      btn = d.querySelector("button");
    if (out) out.textContent = v == null ? "—" : String(v) + " " + x.unit;
    if (btn) {
      btn.textContent = x.type === "Switch" ? (v ? "On" : "Off") : "Hold";
      btn.className = v ? "green" : "";
    }
    if (x.type === "Slider") d.lastChild.value = v ?? 0;
    if (d.querySelector("canvas")) draw(d.lastChild, x, Number(v) || 0);
  });
}
function sample(key, v) {
  values[key] = v;
  if (typeof v === "number") {
    const list = (series[key] ??= []);
    list.push(v);
    if (list.length > 60) list.shift();
  }
}
function demo() {
  if (socket) return;
  items().forEach((x) => {
    if (x.type === "Slider") values[x.key] ??= 35;
    if (!["Graph", "Gauge", "Value", "Text"].includes(x.type)) return;
    const t = Date.now() / 1600;
    if (x.type === "Graph") {
      const n = x.key === "rpm" ? 1380 : 26,
        amp = n * 0.08;
      for (let i = series[x.key] ? 0 : 59; i >= 0; i--) {
        const u = t - i * 0.45;
        sample(
          x.key,
          Math.round(
            n +
              amp *
                (Math.sin(u) + 0.6 * Math.sin(2.4 * u) + Math.random() * 0.45),
          ),
        );
      }
    } else
      values[x.key] =
        { battery: 82, temp: 24.6, rssi: -54, humidity: 61 }[x.key] ??
        (x.type === "Text" ? "Ready" : 52);
  });
  paint();
}
el("mode").onclick = () => {
  release?.();
  running = !running;
  render();
};
window.onresize = paint;
reset();
render();
demo();
setInterval(demo, 750);
function disconnect(message = "● Demo") {
  release?.();
  const prev = socket;
  socket = null;
  prev?.close();
  reset();
  el("status").textContent = message;
  el("connect").textContent = "Connect";
  render();
  demo();
}
el("connect").onclick = () => {
  if (socket) {
    disconnect();
    return;
  }
  modal(
    "Connect device",
    "<p>Use a trusted local network. The sample firmware uses unencrypted WebSocket on port 81.</p>",
    () => {
      let ws;
      try {
        const url = new URL(el("address").value);
        if (!["ws:", "wss:"].includes(url.protocol)) throw Error();
        ws = new WebSocket(url);
      } catch {
        alert("Check the WebSocket URL and page protocol.");
        return false;
      }
      reset();
      socket = ws;
      render();
      el("status").textContent = "Connecting…";
      el("connect").textContent = "Disconnect";
      ws.onopen = () => {
        if (socket === ws) el("status").textContent = "● Connected";
      };
      ws.onclose = () => {
        if (socket === ws) {
          running = false;
          disconnect();
          alert("Connection closed. Returned to demo mode.");
        }
      };
      ws.onmessage = (e) => {
        if (socket !== ws || typeof e.data !== "string" || e.data.length > 8192)
          return;
        try {
          const obj = JSON.parse(e.data);
          for (const { key } of items()) {
            const v = obj.key === key ? obj.value : obj[key];
            if (
              typeof v === "boolean" ||
              Number.isFinite(v) ||
              (typeof v === "string" && v.length < 128)
            )
              sample(key, v);
          }
          paint();
        } catch {}
      };
    },
    "Connect",
  );
  field("WebSocket URL", "address", "ws://192.168.4.1:81/");
};
el("exportBtn").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(board(), null, 2)], { type: "application/json" }),
  );
  a.download = "panel.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
el("importBtn").onclick = () => el("file").click();
el("file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  e.target.value = "";
  try {
    if (f.size > 500000) throw Error();
    const p = JSON.parse(await f.text());
    if (
      typeof p.name !== "string" ||
      typeof p.html !== "string" ||
      !Array.isArray(p.items) ||
      p.items.length > 200
    )
      throw Error();
    const keys = new Set();
    for (const x of p.items) {
      if (
        typeof x.type !== "string" ||
        !Object.hasOwn(types, x.type) ||
        typeof x.label !== "string" ||
        typeof x.unit !== "string" ||
        typeof x.key !== "string" ||
        !/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(x.key) ||
        keys.has(x.key) ||
        !Number.isInteger(x.w) ||
        x.w < 1 ||
        x.w > 6 ||
        !Number.isInteger(x.h) ||
        x.h < 1 ||
        x.h > 4
      )
        throw Error();
      keys.add(x.key);
    }
    projects.push(p);
    switchBoard(projects.length - 1);
    save();
  } catch {
    alert("Invalid PanelForge JSON or file too large.");
  }
};
el("code").onclick = () => {
  modal(
    "Custom view",
    '<p>HTML, CSS and JS · Isolated preview. Only run code you trust.</p><textarea id="source"></textarea><button type="button" id="preview">Run preview</button><iframe sandbox="allow-scripts" title="Custom preview"></iframe>',
    () => change(() => (board().html = el("source").value)),
  );
  el("source").value = board().html;
  el("preview").onclick = () =>
    (document.querySelector("iframe").srcdoc =
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'\">" +
      el("source").value);
};
