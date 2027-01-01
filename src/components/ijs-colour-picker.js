/* =========================================================================================================
   ijs-colour-picker.js — a colour picker that stays inside the window
   ---------------------------------------------------------------------------------------------------------
   Drop-in. Load it on any page:

       <script src="ijs-colour-picker.js" defer></script>

   and every <input type="color"> on that page (including ones made later) opens this picker instead of the
   browser's own, which is placed by the browser and can open half outside the window. This one is part of
   the page: it opens beside the swatch, flips above it when there is no room below, and is always pushed
   back inside the visible area.

   Nothing else on the page changes. The input keeps its value, and fires "input" while a colour is being
   chosen and "change" when the picker closes, exactly as the browser's picker does.

   Optional, for a page that wants a picker on something that is not an input:
       IJSColourPicker.open(anchorElement, { value: '#fd5457', onInput: fn(hex), onChange: fn(hex) })
       IJSColourPicker.close()
   Colours: set --ijcp-bg, --ijcp-fg, --ijcp-line, --ijcp-field on :root to match the page (dark by default).
   ========================================================================================================= */
(function () {
    'use strict';
    if (window.IJSColourPicker) return;
    var doc = document, W = 232, GAP = 8, EDGE = 8;
    var PRESETS = ['#000000', '#ffffff', '#84848b', '#fd5457', '#f26b21', '#ffb400', '#00a676', '#2f6bff', '#b56bff'];

    var css = doc.createElement('style');
    css.textContent =
        '.ijcp{position:fixed;z-index:2147483000;left:0;top:0;width:' + W + 'px;max-width:calc(100vw - ' + EDGE * 2 + 'px);max-height:calc(100vh - ' + EDGE * 2 + 'px);overflow:auto;box-sizing:border-box;padding:12px;' +
            'background:var(--ijcp-bg,#1f2023);color:var(--ijcp-fg,#ededec);border:1px solid var(--ijcp-line,#3c3d44);border-radius:10px;' +
            'box-shadow:0 16px 44px rgba(0,0,0,.38);font:500 12px/1.2 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;' +
            'letter-spacing:0;text-transform:none;text-align:left;user-select:none;-webkit-user-select:none}' +
        '.ijcp *{box-sizing:border-box}' +
        ':where(.ijcp) button{all:unset;box-sizing:border-box;cursor:pointer}' +
        '.ijcp-sv{position:relative;height:138px;border-radius:6px;cursor:crosshair;touch-action:none;outline:none;' +
            'background-image:linear-gradient(to top,#000,rgba(0,0,0,0)),linear-gradient(to right,#fff,rgba(255,255,255,0))}' +
        '.ijcp-hue{position:relative;height:14px;margin-top:10px;border-radius:7px;cursor:ew-resize;touch-action:none;outline:none;' +
            'background:linear-gradient(to right,#f00 0%,#ff0 16.66%,#0f0 33.33%,#0ff 50%,#00f 66.66%,#f0f 83.33%,#f00 100%)}' +
        '.ijcp-sv i,.ijcp-hue i{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.55),0 1px 3px rgba(0,0,0,.4);pointer-events:none}' +
        '.ijcp-hue i{top:50%}' +
        '.ijcp-sv:focus-visible,.ijcp-hue:focus-visible{box-shadow:0 0 0 2px var(--ijcp-bg,#1f2023),0 0 0 4px #fd5457}' +
        '.ijcp-row{display:flex;align-items:center;gap:8px;margin-top:10px}' +
        '.ijcp-now{flex:none;width:30px;height:30px;border-radius:6px;border:1px solid var(--ijcp-line,#3c3d44)}' +
        '.ijcp-hex{flex:1;min-width:0;height:30px;padding:0 9px;border-radius:6px;border:1px solid var(--ijcp-line,#3c3d44);background:var(--ijcp-field,#2a2b2f);color:inherit;' +
            'font:500 12px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;text-transform:lowercase;user-select:text;-webkit-user-select:text;outline:none}' +
        '.ijcp-hex:focus{border-color:#fd5457}' +
        '.ijcp-hex.is-bad{border-color:#d6453f}' +
        '.ijcp-drop{flex:none;width:30px;height:30px;display:flex;align-items:center;justify-content:center;border-radius:6px;border:1px solid var(--ijcp-line,#3c3d44);background:var(--ijcp-field,#2a2b2f)}' +
        '.ijcp-drop:hover,.ijcp-drop:focus-visible{border-color:#fd5457;color:#fd5457}' +
        '.ijcp-drop svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}' +
        '.ijcp-sw{display:grid;grid-template-columns:repeat(9,1fr);gap:4px;margin-top:10px}' +
        '.ijcp-sw button{aspect-ratio:1;border-radius:4px;border:1px solid var(--ijcp-line,#3c3d44)}' +
        '.ijcp-sw button:hover,.ijcp-sw button:focus-visible{outline:2px solid #fd5457;outline-offset:1px}';
    (doc.head || doc.documentElement).appendChild(css);

    /* ── colour maths ──────────────────────────────────────────────────────────────────────────────────── */
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function parse(v) {
        v = String(v || '').trim().replace(/^#/, '');
        if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/./g, '$&$&');
        return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toLowerCase() : null;
    }
    function toHsv(hex) {
        var n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, h = 0;
        if (d) {
            if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
            h *= 60; if (h < 0) h += 360;
        }
        return { h: h, s: max ? d / max : 0, v: max };
    }
    function toHex(h, s, v) {
        var c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c, r = 0, g = 0, b = 0;
        if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
        else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
        return '#' + [r, g, b].map(function (k) { return ('0' + Math.round((k + m) * 255).toString(16)).slice(-2); }).join('');
    }

    /* ── the one picker ────────────────────────────────────────────────────────────────────────────────── */
    var pop = null, anchor = null, opts = null, hsv = null, first = '', last = '', els = {};

    function build() {
        function el(tag, cls) { var n = doc.createElement(tag); if (cls) n.className = cls; return n; }
        pop = el('div', 'ijcp');
        pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Choose a colour');
        els.sv = el('div', 'ijcp-sv'); els.svT = el('i'); els.sv.appendChild(els.svT);
        els.sv.tabIndex = 0; els.sv.setAttribute('role', 'slider'); els.sv.setAttribute('aria-label', 'Saturation and brightness');
        els.hue = el('div', 'ijcp-hue'); els.hueT = el('i'); els.hue.appendChild(els.hueT);
        els.hue.tabIndex = 0; els.hue.setAttribute('role', 'slider'); els.hue.setAttribute('aria-label', 'Hue');
        var row = el('div', 'ijcp-row');
        els.now = el('span', 'ijcp-now');
        els.hex = el('input', 'ijcp-hex'); els.hex.type = 'text'; els.hex.maxLength = 7; els.hex.spellcheck = false; els.hex.autocomplete = 'off'; els.hex.setAttribute('aria-label', 'Hex colour');
        row.appendChild(els.now); row.appendChild(els.hex);
        if (window.EyeDropper) {
            var drop = el('button', 'ijcp-drop'); drop.type = 'button'; drop.title = 'Pick a colour from the screen'; drop.setAttribute('aria-label', drop.title);
            drop.innerHTML = '<svg viewBox="0 0 16 16"><path d="M9.5 4.5l2 2M2.5 13.5l.6-2.6 6-6 2 2-6 6zM10.6 3.4l.8-.8a1.4 1.4 0 0 1 2 2l-.8.8"/></svg>';
            drop.addEventListener('click', function () {
                new window.EyeDropper().open().then(function (r) { var h = parse(r.sRGBHex); if (h) { hsv = toHsv(h); paint(true); } }).catch(function () {});
            });
            row.appendChild(drop);
        }
        var sw = el('div', 'ijcp-sw');
        PRESETS.forEach(function (c) {
            var b = el('button'); b.type = 'button'; b.style.background = c; b.title = c; b.setAttribute('aria-label', c);
            b.addEventListener('click', function () { hsv = toHsv(c); paint(true); });
            sw.appendChild(b);
        });
        pop.appendChild(els.sv); pop.appendChild(els.hue); pop.appendChild(row); pop.appendChild(sw);

        drag(els.sv, function (x, y) { hsv.s = x; hsv.v = 1 - y; });
        drag(els.hue, function (x) { hsv.h = Math.min(359.999, x * 360); });
        els.sv.addEventListener('keydown', function (e) {
            var k = e.shiftKey ? 0.1 : 0.02, used = true;
            if (e.key === 'ArrowLeft') hsv.s = clamp(hsv.s - k, 0, 1); else if (e.key === 'ArrowRight') hsv.s = clamp(hsv.s + k, 0, 1);
            else if (e.key === 'ArrowUp') hsv.v = clamp(hsv.v + k, 0, 1); else if (e.key === 'ArrowDown') hsv.v = clamp(hsv.v - k, 0, 1); else used = false;
            if (used) { e.preventDefault(); paint(true); }
        });
        els.hue.addEventListener('keydown', function (e) {
            var k = e.shiftKey ? 20 : 4, used = true;
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') hsv.h = clamp(hsv.h - k, 0, 359.999); else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') hsv.h = clamp(hsv.h + k, 0, 359.999); else used = false;
            if (used) { e.preventDefault(); paint(true); }
        });
        els.hex.addEventListener('input', function () {
            var h = parse(els.hex.value);
            els.hex.classList.toggle('is-bad', !h && els.hex.value.replace('#', '').length >= 6);
            if (h) { hsv = toHsv(h); paint(true, true); }
        });
        els.hex.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); close(); } });
        els.hex.addEventListener('blur', function () { els.hex.classList.remove('is-bad'); els.hex.value = last; });
    }

    function drag(node, take) {
        function at(e) {
            var r = node.getBoundingClientRect();
            take(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1));
            paint(true);
        }
        node.addEventListener('pointerdown', function (e) {
            if (e.button) return;
            e.preventDefault(); node.focus({ preventScroll: true });
            try { node.setPointerCapture(e.pointerId); } catch (err) {}
            at(e);
            function move(ev) { at(ev); }
            function up() { node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); }
            node.addEventListener('pointermove', move); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
        });
    }

    /* show the colour everywhere in the picker; tell the page when it changed */
    function paint(tell, keepHex) {
        var hex = toHex(hsv.h, hsv.s, hsv.v);
        els.sv.style.backgroundColor = 'hsl(' + hsv.h.toFixed(1) + ',100%,50%)';
        els.svT.style.left = (hsv.s * 100) + '%'; els.svT.style.top = ((1 - hsv.v) * 100) + '%';
        els.hueT.style.left = (hsv.h / 360 * 100) + '%';
        els.now.style.background = hex;
        if (!keepHex) els.hex.value = hex;
        if (tell && hex !== last) {
            last = hex;
            if (opts.input) { opts.input.value = hex; opts.input.dispatchEvent(new Event('input', { bubbles: true })); }
            if (opts.onInput) opts.onInput(hex);
        }
        last = hex;
    }

    /* beside the swatch, wherever there is room; never outside the window */
    function place() {
        if (!pop) return;
        if (!anchor.isConnected) { close(); return; }
        var r = anchor.getBoundingClientRect(), vw = doc.documentElement.clientWidth, vh = window.innerHeight;
        if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw || (!r.width && !r.height)) { close(); return; }
        var w = pop.offsetWidth, h = pop.offsetHeight;
        var below = vh - r.bottom - GAP - EDGE, above = r.top - GAP - EDGE;
        var y = h <= below || below >= above ? r.bottom + GAP : r.top - GAP - h;
        var x = r.left;
        if (x + w > vw - EDGE) x = r.right - w;                                  /* line up with the swatch's other edge */
        pop.style.left = clamp(x, EDGE, Math.max(EDGE, vw - w - EDGE)) + 'px';
        pop.style.top = clamp(y, EDGE, Math.max(EDGE, vh - h - EDGE)) + 'px';
    }

    function open(at, o) {
        if (pop && anchor === at) { close(); return; }
        close();
        if (!els.sv) build();
        anchor = at; opts = o || {};
        first = last = parse(opts.value) || '#000000';
        hsv = toHsv(first);
        doc.body.appendChild(pop);
        paint(false);
        first = last;                                                            /* what it opened on, as the picker spells it */
        place();
        els.sv.focus({ preventScroll: true });
        doc.addEventListener('pointerdown', outside, true);
        doc.addEventListener('keydown', keys, true);
        window.addEventListener('scroll', place, true);
        window.addEventListener('resize', place);
        window.addEventListener('blur', onBlur);
    }
    function close() {
        if (!pop || !pop.isConnected) return;
        doc.removeEventListener('pointerdown', outside, true);
        doc.removeEventListener('keydown', keys, true);
        window.removeEventListener('scroll', place, true);
        window.removeEventListener('resize', place);
        window.removeEventListener('blur', onBlur);
        pop.remove();
        var o = opts, a = anchor, changed = last !== first;
        anchor = opts = null;
        if (changed) {
            if (o.input) o.input.dispatchEvent(new Event('change', { bubbles: true }));
            if (o.onChange) o.onChange(last);
        }
        if (a && a.focus && a.isConnected) { try { a.focus({ preventScroll: true }); } catch (e) {} }
    }
    function outside(e) { if (!pop.contains(e.target) && !(anchor && anchor.contains(e.target))) close(); }
    function keys(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }
    function onBlur() { if (doc.activeElement && doc.activeElement.tagName === 'IFRAME') close(); }      /* a click went into a frame */

    /* every colour input on the page: this picker, not the browser's */
    doc.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('input[type="color"]') : null;
        if (!t) return;
        e.preventDefault();
        if (t.disabled) return;
        open(t, { input: t, value: t.value });
    }, true);

    window.IJSColourPicker = { open: open, close: close, isOpen: function () { return !!(pop && pop.isConnected); } };
})();
