'use strict';

const Derma = (() => {
  const defaults = {
    DFrame: [320, 250], DPanel: [64, 64], DButton: [64, 22],
    DLabel: [64, 20], DScrollPanel: [64, 64], Panel: [64, 64],
  };
  const dockValues = ['NODOCK', 'FILL', 'LEFT', 'RIGHT', 'TOP', 'BOTTOM'];
  const quoted = /^(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')$/s;
  const escapes = { n: '\n', r: '\r', t: '\t', '"': '"', "'": "'", '\\': '\\' };
  const stringsOrComments = /--\[(=*)\[[\s\S]*?(?:\]\1\]|$)|--[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;
  const quotedOrDelimiter = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|[();\n]/g;

  function* statements(source) {
    const stripped = source.replace(stringsOrComments, (match) => (
      match.startsWith('--') ? match.replace(/[^\n]/g, ' ') : match
    ));
    let depth = 0;
    let start = 0;
    let startLine = 1;
    let line = 1;
    for (const token of stripped.matchAll(quotedOrDelimiter)) {
      const value = token[0];
      if (value === '(') depth += 1;
      if (value === ')') depth = Math.max(0, depth - 1);
      if (depth === 0 && (value === '\n' || value === ';')) {
        const text = stripped.slice(start, token.index).trim();
        if (text) yield { line: startLine, text };
        start = token.index + 1;
        startLine = line + Number(value === '\n');
      }
      if (value === '\n') line += 1;
    }
    const text = stripped.slice(start).trim();
    if (text) yield { line: startLine, text };
  }

  function argumentsOf(source) {
    if (!source.trim()) return [];
    const values = [];
    let start = 0;
    let depth = 0;
    for (const token of source.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[(),]/g)) {
      if (token[0] === '(') depth += 1;
      if (token[0] === ')') depth -= 1;
      if (token[0] === ',' && depth === 0) {
        values.push(source.slice(start, token.index).trim());
        start = token.index + 1;
      }
    }
    values.push(source.slice(start).trim());
    return values;
  }

  function string(value) {
    return value.slice(1, -1).replace(/\\([nrt"'\\])/g, (_, key) => escapes[key]);
  }

  function number(value) {
    return typeof value === 'string' && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) &&
      Number.isFinite(Number(value)) && Math.abs(Number(value)) <= 100000;
  }

  const setters = {
    SetSize: ['width', 'height'], SetPos: ['x', 'y'], SetWide: ['width'], SetTall: ['height'],
    SetX: ['x'], SetY: ['y'], SetZPos: ['z'],
  };

  function apply(node, method, args) {
    if (Object.hasOwn(setters, method)) {
      const props = setters[method];
      if (args.length !== props.length || !args.every(number)) return false;
      props.forEach((prop, index) => { node[prop] = Number(args[index]); });
      if (props.includes('x') || props.includes('y')) node.center = false;
      return true;
    }
    if (method === 'DockPadding' || method === 'DockMargin') {
      if (args.length !== 4 || !args.every(number)) return false;
      node[method === 'DockPadding' ? 'padding' : 'margin'] = args.map(Number);
      return true;
    }
    if (method === 'Dock' && args.length === 1) {
      const dock = dockValues[args[0]] || args[0];
      if (!dockValues.includes(dock)) return false;
      node.dock = dock;
      return true;
    }
    if ((method === 'SetText' || method === 'SetTitle' || method === 'SetFont') && args.length === 1 && quoted.test(args[0])) {
      const prop = { SetText: 'text', SetTitle: 'title', SetFont: 'font' }[method];
      node[prop] = string(args[0]);
      return true;
    }
    if ((method === 'SetVisible' || method === 'ShowCloseButton') && args.length === 1 && /^(true|false)$/.test(args[0])) {
      node[method === 'SetVisible' ? 'visible' : 'close'] = args[0] === 'true';
      return true;
    }
    if ((method === 'SetTextColor' || method === 'SetBackgroundColor') && args.length === 1) {
      const color = args[0].match(/^Color\s*\(([\s\S]*)\)$/);
      if (!color) return false;
      const values = argumentsOf(color[1]);
      if (![3, 4].includes(values.length) || !values.every(number)) return false;
      const [red, green, blue, alpha = 255] = values.map((value) => Math.max(0, Math.min(255, Number(value))));
      node[method === 'SetTextColor' ? 'color' : 'background'] = `rgba(${red}, ${green}, ${blue}, ${alpha / 255})`;
      return true;
    }
    if (args.length === 0 && method === 'Center') {
      node.center = true;
      return true;
    }
    return args.length === 0 && method === 'MakePopup';
  }

  function parse(source) {
    const aliases = new Map();
    const roots = [];
    const diagnostics = [];
    let blockDepth = 0;
    for (const { line, text } of statements(source)) {
      const warn = (message) => diagnostics.push({ line, message });
      // ponytail: Skip control flow and callbacks. An AST is needed to model general Lua expressions.
      const words = text.replace(stringsOrComments, '').match(/\b(?:function|if|repeat|do|end|until)\b/g) || [];
      if (blockDepth || words.length) {
        if (!blockDepth) warn('Lua callbacks and control flow are outside the layout preview.');
        for (const word of words) blockDepth = Math.max(0, blockDepth + (word === 'end' || word === 'until' ? -1 : 1));
        continue;
      }
      const match = text.match(/^(?:(?:local\s+)?([a-z_]\w*)\s*=\s*)?(?:vgui\s*\.\s*(Create)|([a-z_]\w*)\s*:\s*(?:(GetCanvas)\s*\(\s*\)\s*:\s*)?([a-z_]\w*))\s*\(([\s\S]*)\)$/i);
      if (!match) {
        warn('Unsupported Lua statement.');
        continue;
      }
      const [, alias, create, receiver, canvas, method, raw] = match;
      const args = argumentsOf(raw);
      if (create || (method === 'Add' && !canvas)) {
        const [type, rootParent] = args;
        const parentName = create ? rootParent : receiver;
        const parent = parentName && parentName !== 'nil' ? aliases.get(parentName) : null;
        if (!quoted.test(type) || !Object.hasOwn(defaults, string(type)) || args.length > (create ? 3 : 1)) {
          warn(`Unsupported panel ${type || 'type'}.`);
        } else if (parentName && parentName !== 'nil' && !parent) {
          warn(`Unknown parent panel ${parentName}.`);
        } else {
          const kind = string(type);
          const [width, height] = defaults[kind];
          const node = { kind, width, height, x: 0, y: 0, z: 0, children: [], visible: true, close: true,
            dock: 'NODOCK', margin: [0, 0, 0, 0], padding: kind === 'DFrame' ? [5, 29, 5, 5] : [0, 0, 0, 0] };
          (parent ? parent.children : roots).push(node);
          if (alias) aliases.set(alias, node);
        }
        continue;
      }
      const node = aliases.get(receiver);
      if (!node) {
        warn(`Unknown panel ${receiver}.`);
      } else if (canvas && (node.kind !== 'DScrollPanel' || method !== 'DockPadding')) {
        warn('GetCanvas() supports DockPadding on a DScrollPanel.');
      } else if (node.kind === 'DScrollPanel' && method === 'DockPadding' && !canvas) {
        warn('Use GetCanvas():DockPadding to pad the contents of a DScrollPanel.');
      } else if (alias || !apply(node, method, args)) {
        warn(`${method} or its arguments are unsupported.`);
      }
    }
    return { roots, diagnostics };
  }

  function layout(nodes, width, height, [padLeft, padTop, padRight, padBottom] = [0, 0, 0, 0]) {
    let left = padLeft;
    let top = padTop;
    let right = width - padRight;
    let bottom = height - padBottom;
    const visible = nodes.filter((node) => node.visible).sort((first, second) => first.z - second.z);
    const boxes = new Map();
    for (const node of [...visible.filter(({ dock }) => dock !== 'FILL'), ...visible.filter(({ dock }) => dock === 'FILL')]) {
      const [ml, mt, mr, mb] = node.margin;
      let w = Math.max(0, node.width);
      let h = Math.max(0, node.height);
      let x = node.center ? (width - w) / 2 : node.x;
      let y = node.center ? (height - h) / 2 : node.y;
      const remainingWidth = Math.max(0, right - left - ml - mr);
      const remainingHeight = Math.max(0, bottom - top - mt - mb);
      if (node.dock !== 'NODOCK') {
        x = left + ml;
        y = top + mt;
        if (['FILL', 'TOP', 'BOTTOM'].includes(node.dock)) w = remainingWidth;
        if (['FILL', 'LEFT', 'RIGHT'].includes(node.dock)) h = remainingHeight;
        if (node.dock === 'TOP') top += mt + h + mb;
        if (node.dock === 'BOTTOM') {
          y = bottom - mb - h;
          bottom -= mt + h + mb;
        }
        if (node.dock === 'LEFT') left += ml + w + mr;
        if (node.dock === 'RIGHT') {
          x = right - mr - w;
          right -= ml + w + mr;
        }
      }
      boxes.set(node, { ...node, x, y, width: w, height: h, children: layout(node.children, w, h, node.padding), original: node });
    }
    return visible.map((node) => boxes.get(node));
  }

  return { parse, layout };
})();

if (typeof module !== 'undefined') module.exports = Derma;
