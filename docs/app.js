'use strict';

const example = `-- A simple Sandbox server browser
local frame = vgui.Create("DFrame")
frame:SetSize(400, 306)
frame:SetTitle("Sandbox Server Browser")
frame:Center(); frame:MakePopup()
frame:DockPadding(14, 36, 14, 14)

local title = frame:Add("DLabel")
title:SetText("Choose a server")
title:SetFont("DermaLarge")
title:Dock(TOP); title:SetTall(30)

local join = frame:Add("DButton")
join:SetText("Join server")
join:Dock(BOTTOM); join:SetTall(32)
join:DockMargin(0, 9, 0, 0)

local servers = frame:Add("DScrollPanel")
servers:Dock(FILL)
servers:GetCanvas():DockPadding(6, 6, 6, 6)

local first = servers:Add("DButton")
first:SetText("Construct Playground       ·       12 / 24")
first:Dock(TOP); first:SetTall(36)
first:DockMargin(0, 0, 0, 5)

local second = servers:Add("DButton")
second:SetText("Flatgrass Builders       ·       7 / 16")
second:Dock(TOP); second:SetTall(36)
second:DockMargin(0, 0, 0, 5)

local third = servers:Add("DButton")
third:SetText("Downtown Sandbox       ·       18 / 32")
third:Dock(TOP); third:SetTall(36)
`;

const source = document.querySelector('#source');
const gutter = document.querySelector('#gutter');
const highlight = document.querySelector('#highlight');
const viewport = document.querySelector('#viewport');
const stage = document.querySelector('#stage');
const clip = document.querySelector('#viewport-clip');
const resolution = document.querySelector('#resolution');
const diagnostics = document.querySelector('#diagnostics');
const status = document.querySelector('#status');
const panelCount = document.querySelector('#panel-count');
const lineCount = document.querySelector('#line-count');
const empty = document.querySelector('#empty');
const tokenPattern = /(--.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(\b(?:local|function|end|true|false|nil)\b)|(([.:])[a-z_]\w*)/gi;
const tokenClasses = ['comment', 'string', 'number', 'keyword', 'method'];
const widgetClasses = { DFrame: 'frame', DPanel: 'panel', DLabel: 'widget-label', DButton: 'widget-button', DScrollPanel: 'widget-scroll' };
let parsed;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function syncScroll() {
  highlight.scrollTop = source.scrollTop;
  highlight.scrollLeft = source.scrollLeft;
  gutter.scrollTop = source.scrollTop;
}

function fitEditor() {
  highlight.style.width = `${source.clientWidth}px`;
  highlight.style.height = `${source.clientHeight}px`;
  gutter.style.height = `${source.clientHeight}px`;
  syncScroll();
}

function showCode(lines, warnings) {
  const numbers = document.createDocumentFragment();
  const code = document.createDocumentFragment();
  for (const [index, line] of lines.entries()) {
    const warn = warnings.has(index + 1) ? 'warn' : '';
    numbers.append(element('span', warn, String(index + 1)));
    const row = element('span', `line ${warn}`);
    let position = 0;
    for (const token of line.matchAll(tokenPattern)) {
      row.append(line.slice(position, token.index));
      row.append(element('span', tokenClasses[token.slice(1, 6).findIndex(Boolean)], token[0]));
      position = token.index + token[0].length;
    }
    row.append(line.slice(position) || (position === 0 ? '\u200b' : ''));
    code.append(row);
  }
  gutter.replaceChildren(numbers);
  highlight.replaceChildren(code);
  fitEditor();
}

function drawWidgets(container, boxes) {
  let count = 0;
  for (const box of boxes) {
    const className = widgetClasses[box.kind] || '';
    const widget = element(box.kind === 'DButton' ? 'button' : 'div', `widget ${className}`);
    if (box.kind === 'DButton') widget.type = 'button';
    Object.assign(widget.style, {
      left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px`,
      color: box.color || '', background: box.background || '',
    });
    if (box.font === 'DermaLarge') widget.classList.add('derma-large');
    if (box.font === 'DermaDefaultBold') widget.classList.add('derma-bold');
    if (box.kind === 'DFrame') {
      const title = element('div', 'frame-title', box.title ?? 'Window');
      if (box.close) {
        const close = element('button', 'frame-close', '×');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close preview frame');
        close.addEventListener('click', () => { widget.hidden = true; });
        title.append(close);
      }
      widget.append(title);
    }
    if (box.kind === 'DLabel' || box.kind === 'DButton') widget.textContent = box.text ?? box.kind;
    container.append(widget);
    const inner = element('div', 'inner');
    if (box.children.length) {
      widget.append(inner);
      if (box.kind === 'DScrollPanel') {
        const bottom = Math.max(...box.children.map((child) => child.y + child.height + child.margin[3]));
        inner.style.height = `${bottom + box.padding[3]}px`;
        if (bottom + box.padding[3] > box.height) {
          const innerWidth = widget.clientWidth;
          if (innerWidth < box.width) {
            count += drawWidgets(inner, Derma.layout(box.children.map((child) => child.original), innerWidth, box.height, box.padding));
            count += 1;
            continue;
          }
        }
      }
      count += drawWidgets(inner, box.children);
    }
    count += 1;
  }
  return count;
}

function fitViewport() {
  const [width, height] = resolution.value.split('x').map(Number);
  const scale = Math.min(1, (stage.clientWidth - 40) / width, (stage.clientHeight - 40) / height);
  clip.style.width = `${width * scale}px`;
  clip.style.height = `${height * scale}px`;
  viewport.style.width = `${width}px`;
  viewport.style.height = `${height}px`;
  viewport.style.transform = `scale(${scale})`;
}

function showPreview() {
  const [width, height] = resolution.value.split('x').map(Number);
  fitViewport();
  viewport.replaceChildren();
  const count = drawWidgets(viewport, Derma.layout(parsed.roots, width, height));
  panelCount.textContent = `${count} ${count === 1 ? 'panel' : 'panels'}`;
  empty.hidden = count !== 0;
}

function chooseLine(lines, line) {
  const start = lines.slice(0, line - 1).reduce((offset, text) => offset + text.length + 1, 0);
  source.focus();
  source.setSelectionRange(start, start + lines[line - 1].length);
  const lineHeight = parseFloat(getComputedStyle(source).lineHeight);
  source.scrollTop = Math.max(0, (line - 1) * lineHeight - source.clientHeight / 3);
  syncScroll();
}

function update() {
  parsed = Derma.parse(source.value);
  const lines = source.value.split('\n');
  showCode(lines, new Set(parsed.diagnostics.map(({ line }) => line)));
  lineCount.textContent = `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`;
  const warnings = parsed.diagnostics.length;
  status.classList.toggle('has-warnings', warnings > 0);
  status.textContent = warnings ? `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}` : 'No layout warnings';
  diagnostics.hidden = warnings === 0;
  diagnostics.replaceChildren(...parsed.diagnostics.map(({ line, message }) => {
    const button = element('button', '', `Line ${line} · ${message}`);
    button.type = 'button';
    button.addEventListener('click', () => chooseLine(lines, line));
    return button;
  }));
  showPreview();
}

let pendingUpdate;
source.addEventListener('input', () => {
  window.cancelAnimationFrame(pendingUpdate);
  pendingUpdate = window.requestAnimationFrame(update);
});
source.addEventListener('scroll', syncScroll);
resolution.addEventListener('change', showPreview);
document.querySelector('#example').addEventListener('click', () => {
  source.value = example;
  source.scrollTo(0, 0);
  update();
});
new ResizeObserver(fitViewport).observe(stage);
new ResizeObserver(fitEditor).observe(source);
source.value = example;
update();
