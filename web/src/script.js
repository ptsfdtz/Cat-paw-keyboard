(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const pads = [...$("pawContainer").querySelectorAll("button")];
  const positions = ["左外趾", "左内趾", "右内趾", "右外趾", "掌心"];
  const keys = {
    "方向": ["Left", "Up", "Down", "Right"],
    "常用": ["Space", "Enter", "Tab", "Esc", "Delete", "Backspace", "Home", "End", "PageUp", "PageDown"],
    "字母": [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"],
    "数字": [..."0123456789"],
    "功能": Array.from({ length: 12 }, (_, i) => "F" + (i + 1)),
  };
  const short = {
    Left: "←", Up: "↑", Down: "↓", Right: "→", Space: "空格", Enter: "回车",
    Backspace: "退格", Delete: "Del", PageUp: "PgUp", PageDown: "PgDn",
  };
  const strokes = { Ctrl: "⌃", Shift: "⇧", Alt: "⌥", Meta: "⌘" };
  const modifiers = [...$("modifiers").querySelectorAll("input")];
  const key = $("key");
  const storage = "cat-paw.layout.v1";
  const version = 1;
  const presets = {
    arrows: ["Left", "Up", "Down", "Right", "Space"],
    edit: ["Ctrl+Z", "Ctrl+X", "Ctrl+C", "Ctrl+V", "Enter"],
    digits: ["1", "2", "3", "4", "5"],
  };
  for (const [title, options] of Object.entries(keys)) {
    const group = document.createElement("optgroup");
    group.label = title;
    for (const value of options) {
      group.append(new Option(short[value] ? short[value] + "  " + value : value, value));
    }
    key.append(group);
  }
  function readLayout(raw) {
    if (!raw || raw.length > 4096) throw new Error("无效大小");
    const obj = JSON.parse(raw);
    if (obj?.version !== version || !Array.isArray(obj.bindings) || obj.bindings.length !== pads.length) {
      throw new Error("无效版本或键数");
    }
    const known = new Set(Object.values(keys).flat());
    for (const value of obj.bindings) {
      if (typeof value !== "string") throw new Error("无效键位");
      const parts = value.split("+");
      if (!known.has(parts.pop())) throw new Error("未知按键");
      const canonical = modifiers.map(box => box.value).filter(name => parts.includes(name));
      if (canonical.join("+") !== parts.join("+") || canonical.length !== parts.length) {
        throw new Error("无效组合键");
      }
    }
    return obj.bindings;
  }

  const undo = [];
  let selected = 4;
  let bindings = presets.arrows;
  let dark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches || false;
  let corrupted = false;
  function notify(text) {
    $("status").textContent = text;
  }
  try {
    dark = (localStorage.getItem(storage + ".theme") ?? (dark ? "dark" : "light")) === "dark";
    const raw = localStorage.getItem(storage);
    if (raw !== null) {
      try {
        bindings = readLayout(raw);
        notify("已读取本地布局。");
      } catch {
        corrupted = true;
        notify("旧布局无法读取，已保留原数据。可导入备份或导出当前布局。");
      }
    } else {
      notify("编辑后自动保存在当前浏览器。");
    }
  } catch {
    notify("无法访问本地存储，请导出布局以便下次使用。");
  }
  function toJSON() {
    return JSON.stringify({ version, bindings }, null, 2);
  }
  function save() {
    if (corrupted) {
      notify("旧布局已保留。当前修改仅在本页生效，请导出备份。");
      return;
    }
    try {
      localStorage.setItem(storage, toJSON());
      notify("已保存到当前浏览器。");
    } catch {
      notify("无法保存，请在关闭页面前导出布局。");
    }
  }
  function render() {
    document.documentElement.classList.toggle("dark", dark);
    $("changeTheme").textContent = dark ? "浅色模式" : "深色模式";
    pads.forEach((pad, index) => {
      const parts = bindings[index].split("+");
      const value = parts.pop();
      const prefix = parts.map(m => strokes[m]).join("");
      pad.classList.toggle("combo", parts.length > 0 || value.length > 3);
      pad.textContent = (prefix ? prefix + "\n" : "") + (short[value] || value);
      pad.title = positions[index] + " · " + bindings[index];
      pad.setAttribute("aria-label", pad.title);
      pad.setAttribute("aria-pressed", String(selected === index));
    });
    for (const button of document.querySelectorAll("[data-preset]")) {
      button.setAttribute("aria-pressed", String(presets[button.dataset.preset].every((v, i) => bindings[i] === v)));
    }
    const parts = bindings[selected].split("+");
    key.value = parts.pop();
    for (const box of modifiers) box.checked = parts.includes(box.value);
    $("active").textContent = positions[selected] + "键";
    $("current").value = bindings[selected];
    $("duplicate").textContent = bindings.some((v, i) => i !== selected && v === bindings[selected])
      ? "另一个键也使用了这个组合。" : "";
    $("undo").disabled = undo.length === 0;
  }
  function change(next) {
    if (next.every((v, i) => v === bindings[i])) return;
    undo.push(bindings);
    if (undo.length > 50) undo.shift();
    bindings = next;
    render();
    save();
  }
  function edit() {
    const parts = modifiers.filter(box => box.checked).map(box => box.value);
    change(bindings.map((v, i) => i === selected ? [...parts, key.value].join("+") : v));
  }
  for (const input of [key, ...modifiers]) input.addEventListener("change", edit);
  pads.forEach((pad, index) => pad.addEventListener("click", () => {
    selected = index;
    render();
  }));
  for (const button of document.querySelectorAll("[data-preset]")) {
    button.addEventListener("click", () => change(presets[button.dataset.preset]));
  }
  $("undo").addEventListener("click", () => {
    if (!undo.length) return;
    bindings = undo.pop();
    render();
    save();
  });
  $("changeTheme").addEventListener("click", () => {
    dark = !dark;
    render();
    try {
      localStorage.setItem(storage + ".theme", dark ? "dark" : "light");
    } catch {
      notify("主题已切换，当前浏览器无法保存设置。");
    }
  });
  $("export").addEventListener("click", () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([toJSON()], { type: "application/json" }));
    link.download = "cat-paw.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  });
  $("import").addEventListener("click", () => $("file").click());
  $("file").addEventListener("change", async event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 4096) throw new Error("文件过大");
      const next = readLayout(await file.text());
      if (!confirm("将五个键位替换为文件中的布局？可用撤销恢复本页上一步。")) return;
      const same = next.every((v, i) => v === bindings[i]);
      corrupted = false;
      if (same) save();
      else change(next);
    } catch {
      notify("导入失败，当前布局未变。请使用本页导出的 JSON 文件。");
    }
  });
  render();
})();
