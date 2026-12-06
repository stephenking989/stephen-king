/* Hidden text-edit mode for Steve. Press E (keyboard only, so phones never trigger it).
   Click any fixed text to edit it, then "Save index.html" downloads the page with the edits.
   Upload that file back to the same folder on GitHub to publish it.
   Load this script BEFORE the page's other scripts so it can snapshot the page as written. */
(function () {
  'use strict';
  var SEL = 'h1,h2,h3,p,li,figcaption,th,td,.lbl,.big,.eyebrow,.lede';
  var INLINE = { B: 1, I: 1, EM: 1, STRONG: 1, SPAN: 1, BR: 1, A: 1, CODE: 1, SUB: 1, SUP: 1, SMALL: 1 };
  // the page as written, before any other script changes it
  var snapshot = document.documentElement.outerHTML;
  var me = document.currentScript;
  function ok(el) {
    if (el.id || el.querySelector('[id]') || !el.textContent.trim()) return false;
    if (el.closest('nav, button, select, label, svg, .deckbar, #edit-bar')) return false;
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (!INLINE[c.tagName]) return false;
    return true;
  }
  var all = document.body ? document.body.querySelectorAll(SEL) : [];
  var idx = [], live = [];
  for (var i = 0; i < all.length; i++) if (ok(all[i])) { idx.push(i); live.push(all[i]); }
  var on = false, changed = {}, bar = null;

  function count() { return Object.keys(changed).length; }
  function status() { if (bar) bar.querySelector('.n').textContent = count() ? count() + ' change' + (count() > 1 ? 's' : '') + ' not saved yet' : 'no changes yet'; }
  function makeBar() {
    var st = document.createElement('style');
    st.textContent = '#edit-bar{position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:9999;display:flex;gap:10px;align-items:center;' +
      'background:#F2D04B;color:#111;font:600 14px/1.2 system-ui,sans-serif;padding:8px 12px;border-radius:0 0 10px 10px;box-shadow:0 4px 16px rgba(0,0,0,.5)}' +
      '#edit-bar button{font:inherit;padding:5px 10px;border-radius:6px;border:1px solid #111;background:#fff;color:#111;cursor:pointer}' +
      '#edit-bar .n{font-weight:400}' +
      'body.editing [data-editable]{outline:1px dashed rgba(242,208,75,.7);outline-offset:2px;cursor:text}' +
      'body.editing [data-editable]:focus{outline:2px solid #F2D04B;background:rgba(242,208,75,.08)}';
    document.head.appendChild(st);
    bar = document.createElement('div'); bar.id = 'edit-bar';
    bar.innerHTML = '<span>Edit mode</span><span class="n"></span><button type="button" data-a="save">Save index.html</button><button type="button" data-a="exit">Done (E)</button>';
    bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'save') save(); else toggle(false); });
    document.body.appendChild(bar);
  }
  function toggle(v) {
    on = v == null ? !on : v;
    if (on && !bar) makeBar();
    bar.hidden = !on;
    document.body.classList.toggle('editing', on);
    live.forEach(function (el, k) {
      if (on) { el.setAttribute('contenteditable', 'true'); el.setAttribute('data-editable', ''); el.setAttribute('spellcheck', 'true'); }
      else { el.removeAttribute('contenteditable'); el.removeAttribute('data-editable'); el.removeAttribute('spellcheck'); }
    });
    if (!on && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    status();
  }
  document.addEventListener('input', function (e) { var k = live.indexOf(e.target); if (k >= 0) { changed[k] = true; status(); } });
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (t.isContentEditable) {
      if (e.key === 'Enter') { e.preventDefault(); t.blur(); }
      if (e.key === 'Escape') t.blur();
      return;
    }
    if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
    if ((e.key === 'e' || e.key === 'E') && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); toggle(); }
  }, true);
  // stop the slide keys (arrows, space, F) from firing while typing
  ['keydown', 'keyup', 'keypress'].forEach(function (t) {
    document.addEventListener(t, function (e) { if (e.target.isContentEditable) e.stopImmediatePropagation(); }, false);
  });
  document.addEventListener('paste', function (e) {
    if (!e.target.isContentEditable) return;
    e.preventDefault();
    document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\s*\n\s*/g, ' '));
  });

  function save() {
    var doc = new DOMParser().parseFromString(snapshot, 'text/html');
    // the scripts after this one had not been read yet when the snapshot was taken
    var after = false;
    Array.prototype.forEach.call(document.querySelectorAll('script[src]'), function (s) {
      if (s === me) { after = true; return; }
      if (after && s.hasAttribute('data-page')) { var n = doc.createElement('script'); n.setAttribute('src', s.getAttribute('src')); n.setAttribute('data-page', ''); doc.body.appendChild(doc.createTextNode('\n')); doc.body.appendChild(n); }
    });
    doc.body.appendChild(doc.createTextNode('\n'));
    var cl = doc.body.querySelectorAll(SEL);
    Object.keys(changed).forEach(function (k) {
      var el = live[k].cloneNode(true);
      el.removeAttribute('contenteditable'); el.removeAttribute('data-editable'); el.removeAttribute('spellcheck');
      cl[idx[k]].innerHTML = el.innerHTML.replace(/&nbsp;/g, ' ');
    });
    // keep the file laid out the way it was written, so the change on GitHub is just the edited text
    var html = ('<!DOCTYPE html>\n' + doc.documentElement.outerHTML)
      .replace(/<html([^>]*)><head>/, '<html$1>\n<head>')
      .replace(/ (hidden|data-page)=""/g, ' $1')
      .replace(/<\/body><\/html>$/, '</body>\n</html>\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = 'index.html';
    document.body.appendChild(a); a.click(); a.remove();
    changed = {}; status();
    bar.querySelector('.n').textContent = 'saved to Downloads: upload it to replace index.html in this folder on GitHub';
  }
})();
