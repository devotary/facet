const assert = require('node:assert/strict');
const { parse, layout } = require('../docs/derma.js');

const { roots, diagnostics } = parse(`--[[local ignored = vgui.Create('DFrame')]]
local frame = vgui.Create(
  "DFrame"
)
frame:SetSize(400, 300); frame:Center()
frame:DockPadding(10, 30, 10, 10)
local scroll = frame:Add('DScrollPanel'); scroll:Dock(FILL)
local button = vgui.Create('DButton', frame)
button:Dock(BOTTOM); button:SetTall(32)
button:DockMargin(0, 5, 0, 0)
button:SetText("Open -- details; now")
button:SetTextColor(Color(255, 180, 50))
button.DoClick = function()
  vgui.Create("DFrame")
end
frame:SetTall(ScrH())
`);
const [frame] = layout(roots, 640, 480);
const [scroll, button] = frame.children;
assert.equal(roots.length, 1);
assert.deepEqual(diagnostics.map(({ line }) => line), [13, 16]);
assert.deepEqual([frame.x, frame.y, frame.width, frame.height], [120, 90, 400, 300]);
assert.deepEqual([scroll.x, scroll.y, scroll.width, scroll.height], [10, 30, 380, 223]);
assert.deepEqual([button.x, button.y, button.width, button.height], [10, 258, 380, 32]);
assert.equal(button.text, 'Open -- details; now');
assert.equal(button.color, 'rgba(255, 180, 50, 1)');
