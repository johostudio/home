(() => {
  'use strict';

  const home = window.JOHO_HOME;
  const $ = id => document.getElementById(id);
  const draftKey = 'joho_home_draft_v1';
  const tokenKey = 'joho_cms_admin_token_v1';
  const past = [], future = [];
  const marks = new WeakMap();
  let data, published, revision, icons, selection, editing, lastInput, lastTime;
  let saving = false;
  let pendingDraft;
  let preserveOnExit = false;

  function status(text, error = false) {
    $('status').textContent = text;
    $('status').classList.toggle('error', error);
  }

  function control(label, text, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.textContent = text;
    button.addEventListener('click', handler);
    return button;
  }

  function updateDraft() {
    const changed = home.fingerprint(data) !== published;
    $('undo').disabled = !past.length;
    $('redo').disabled = !future.length;
    $('publish').disabled = !changed;
    $('draft').hidden = true;
    try {
      if (changed) localStorage.setItem(draftKey, JSON.stringify({ revision, data, savedAt: Date.now() }));
      else localStorage.removeItem(draftKey);
      preserveOnExit = false;
      status(changed ? 'draft saved on this device' : 'up to date with the live site');
    } catch {
      preserveOnExit = changed;
      status('local storage unavailable · download a draft before leaving', true);
    }
  }
  window.addEventListener('beforeunload', event => {
    if (!preserveOnExit) return;
    event.preventDefault();
    event.returnValue = true;
  });

  // Export the editor document only. No passwords, account data or browser
  // storage are included. This works even if the CMS cannot be reached.
  function downloadDraft() {
    const json = JSON.stringify(pendingDraft?.data || data, null, 2);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    link.download = 'joho-home-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  $('download').onclick = $('backup-download').onclick = downloadDraft;
  $('import').onclick = () => $('file').click();
  $('file').onchange = async event => {
    const [file] = event.target.files;
    if (!file) return;
    event.target.value = '';
    try {
      if (file.size > 1000000) throw new Error('choose a homepage JSON file under 1 MB.');
      const doc = home.check(JSON.parse(await file.text()));
      if (doc.socials.length !== icons.length) throw new Error('this file has a different set of social icons.');
      if (home.fingerprint(data) !== published && !window.confirm('Replace your current edits with this file? You can undo this.')) return;
      change(() => { data = doc; });
    } catch (error) {
      status('could not import draft. ' + error.message, true);
    }
  };

  // Group continuous typing, while keeping formatting and row moves undoable.
  function change(fn, input = null) {
    const now = Date.now();
    if (!input || lastInput !== input || now - lastTime > 900) {
      past.push(JSON.stringify(data));
      if (past.length > 80) past.shift();
    }
    lastTime = now;
    lastInput = input;
    future.length = 0;
    fn();
    if (input) drawIndex();
    else draw();
    updateDraft();
  }

  function step(from, to) {
    if (!from.length) return;
    lastInput = null;
    to.push(JSON.stringify(data));
    data = JSON.parse(from.pop());
    draw();
    updateDraft();
  }

  function compact(parts) {
    const out = [];
    for (const part of parts) {
      if (!part.text) continue;
      const last = out.at(-1);
      if (!part.style && last && !last.style) last.text += part.text;
      else out.push({ ...part });
    }
    return out;
  }

  // All ranges refer to plain text offsets, including duplicate words and
  // punctuation. Splitting one highlight keeps the metadata on either side.
  function slice(line, start, end = Infinity) {
    let offset = 0;
    return compact(line.map(part => {
      const text = part.text.slice(Math.max(0, start - offset), Math.max(0, end - offset));
      offset += part.text.length;
      return { ...part, text };
    }));
  }

  function readLine(input) {
    const parts = [];
    const nodes = document.createTreeWalker(input, NodeFilter.SHOW_TEXT);
    while (nodes.nextNode()) {
      const el = nodes.currentNode;
      const mark = el.parentElement.closest('[data-style]');
      parts.push({ ...marks.get(mark), text: el.data.replace(/\u00a0/g, ' ') });
    }
    return compact(parts);
  }

  function copyField(line, name, rowIndex) {
    const input = document.createElement('div');
    input.className = 'copy';
    input.contentEditable = 'plaintext-only';
    input.setAttribute('role', 'textbox');
    input.setAttribute('aria-label', name);
    input.setAttribute('aria-placeholder', 'type here…');
    input.line = line;
    for (const part of line) {
      if (!part.style) input.append(part.text);
      else {
        const mark = document.createElement('span');
        mark.dataset.style = part.style;
        mark.textContent = part.text;
        marks.set(mark, part);
        input.append(mark);
      }
    }

    function syncLine() {
      const parts = readLine(input);
      change(() => line.splice(0, line.length, ...parts), input);
    }
    input.addEventListener('input', syncLine);
    input.addEventListener('click', event => {
      const mark = event.target.closest('[data-style]');
      if (!mark || !getSelection().isCollapsed) return;
      const before = document.createRange();
      before.selectNodeContents(input);
      before.setEndBefore(mark);
      const start = before.toString().length;
      openDetails({ line, start, end: start + mark.textContent.length,
        part: { ...marks.get(mark), text: mark.textContent } });
    });
    input.addEventListener('beforeinput', event => {
      // Browsers can put a caret at the edge of a link *inside* its span.
      // Keep newly appended prose outside the link, including after a paste.
      if (event.cancelable && getSelection().isCollapsed &&
          ['insertText', 'insertFromPaste'].includes(event.inputType)) {
        const text = event.data || event.dataTransfer?.getData('text/plain');
        const range = selectedRange(input);
        if (!text || !range) return;
        let offset = 0;
        for (const child of input.childNodes) {
          const end = offset + child.textContent.length;
          if (marks.has(child) && (range.start === offset || range.start === end)) {
            event.preventDefault();
            const node = document.createTextNode(text);
            if (range.start === end) child.after(node);
            else child.before(node);
            getSelection().collapse(node, text.length);
            syncLine();
            return;
          }
          offset = end;
        }
      }
      if (!['insertParagraph', 'insertLineBreak'].includes(event.inputType)) return;
      event.preventDefault();
      if (rowIndex == null) return;
      const range = selectedRange(input);
      if (!range) return;
      change(() => data.bio.splice(rowIndex, 1, slice(line, 0, range.start), slice(line, range.end)));
      focusRow(rowIndex + 1);
    });
    return input;
  }

  function focusRow(index) {
    const input = $('bio').children[index]?.querySelector('.copy');
    if (input) {
      input.focus();
      getSelection().collapse(input, 0);
    }
  }

  function draw() {
    selection = null;
    $('highlight').classList.remove('ready');
    $('socials').replaceChildren();
    data.socials.forEach((item, i) => {
      const button = control('Edit ' + item.label, '', () => openDetails({ social: i, part: item }));
      button.append(icons[i].cloneNode(true));
      button.classList.toggle('off', item.hidden);
      $('socials').append(button);
    });
    $('tagline').replaceChildren(copyField(data.tagline, 'Intro'));
    $('credit').replaceChildren(copyField(data.credit, 'Footer'));
    $('bio').replaceChildren();
    data.bio.forEach((line, i) => {
      const row = document.createElement('div');
      row.className = 'row';
      const actions = document.createElement('div');
      actions.className = 'row-controls';
      for (const direction of [-1, 1]) {
        const next = i + direction;
        const up = direction < 0;
        const button = control('Move line ' + (i + 1) + (up ? ' up' : ' down'), up ? '↑' : '↓', () => {
          change(() => data.bio.splice(next, 0, ...data.bio.splice(i, 1)));
          focusRow(next);
        });
        button.disabled = next < 0 || next >= data.bio.length;
        actions.append(button);
      }
      actions.append(control('Remove line ' + (i + 1), '×', () => change(() => data.bio.splice(i, 1))));
      row.append(copyField(line, 'Bio line ' + (i + 1), i), actions);
      $('bio').append(row);
    });
    drawIndex();
  }

  function drawIndex() {
    const list = $('marks');
    const socials = $('social-index');
    const terms = $('link-search').value.toLowerCase().trim().split(/\s+/);
    const matches = part => {
      const value = [part.text, part.label, part.href, part.title, part.description].join(' ').toLowerCase();
      return terms.every(term => value.includes(term));
    };
    list.replaceChildren();
    socials.replaceChildren();
    for (const line of [data.tagline, ...data.bio, data.credit]) {
      let end = 0;
      for (const part of line) {
        end += part.text.length;
        if (!part.style || !matches(part)) continue;
        const target = { part, line, start: end - part.text.length, end };
        const button = control('Edit ' + part.text, '', () => openDetails(target));
        const label = document.createElement('span');
        label.textContent = part.text;
        button.classList.toggle('no-link', !part.href);
        button.append(label);
        list.append(button);
      }
    }
    data.socials.forEach((part, social) => {
      if (!matches(part)) return;
      const button = control('Edit social link ' + part.label, '', () => openDetails({ social, part }));
      const label = document.createElement('span');
      label.textContent = part.label;
      button.append(icons[social].cloneNode(true), label);
      if (part.hidden) {
        const hidden = document.createElement('small');
        hidden.textContent = 'hidden';
        button.append(hidden);
      }
      socials.append(button);
    });
    $('count').textContent = list.children.length;
    $('social-count').textContent = socials.children.length;
    list.previousElementSibling.hidden = !list.children.length;
    socials.previousElementSibling.hidden = !socials.children.length;
    $('no-matches').hidden = list.children.length + socials.children.length > 0;
  }
  $('link-search').addEventListener('input', () => {
    drawIndex();
    $('link-index').scrollTop = 0;
  });

  function selectedRange(input) {
    const current = getSelection();
    if (!current.rangeCount) return null;
    const range = current.getRangeAt(0);
    if (!input.contains(range.commonAncestorContainer)) return null;
    const before = range.cloneRange();
    before.selectNodeContents(input);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    return { line: input.line, start, end: start + range.toString().length };
  }

  function rememberSelection() {
    if (document.querySelector('dialog[open]')) return;
    const current = getSelection();
    const node = current.anchorNode;
    const input = (node?.nodeType === 1 ? node : node?.parentElement)?.closest('.copy');
    if (!input) return;
    const range = selectedRange(input);
    selection = null;
    if (range && current.toString().trim()) {
      const text = current.toString();
      range.start += text.length - text.trimStart().length;
      range.end -= text.length - text.trimEnd().length;
      selection = range;
    }
    $('highlight').classList.toggle('ready', !!selection);
  }

  function highlight() {
    if (!selection) {
      status('select a word or phrase in one line first, then choose highlight.');
      return;
    }
    const { line, start, end } = selection;
    const parts = slice(line, start, end);
    const text = parts.map(item => item.text).join('');
    const existing = parts.length === 1 && parts[0].style;
    const part = existing ? parts[0] : { text, style: 'highlight', newTab: true };
    openDetails({ line, start, end, part, creating: !existing });
  }

  function openDetails(target) {
    editing = target;
    const { part, social, creating } = target;
    const icon = social != null;
    $('details-title').textContent = icon ? 'edit social link' : creating ? 'new highlight' : 'edit highlight';
    $('label-name').textContent = icon ? 'icon label' : 'display text';
    $('label').value = icon ? part.label : part.text;
    $('appearance').hidden = icon;
    $('visibility').hidden = !icon;
    $('remove').hidden = icon || !!creating;
    $('details-form').elements.style.value = part.style || 'highlight';
    for (const field of ['href','title','description','image']) {
      $(field).value = part[field] || '';
      $(field).setCustomValidity('');
    }
    $('new-tab').checked = !!part.newTab;
    $('hide').checked = !!part.hidden;
    $('image-status').hidden = true;
    updateSample();
    $('details').showModal();
    $('details').scrollTop = 0;
    $('href').focus({ preventScroll: true });
  }

  function apply(part) {
    const { social, line, start, end } = editing;
    $('details').close();
    change(() => {
      if (social != null) data.socials[social] = part;
      else {
        const parts = compact([...slice(line, 0, start), part, ...slice(line, end)]);
        line.splice(0, line.length, ...parts);
      }
    });
  }

  function urlValue(field) {
    const value = $(field).value.trim();
    if (/^(?:[\w-]+\.)+[a-z]{2,}(?:[/?#]|$)/i.test(value) &&
        !/\.(?:html?|png|jpe?g|gif|svg|webp|avif|pdf)(?:[?#]|$)/i.test(value)) return 'https://' + value;
    return value;
  }

  function imageStatus(message, error = false) {
    $('image-status').hidden = !message;
    $('image-status').textContent = message;
    $('image-status').classList.toggle('error', error);
  }

  // Only create text nodes from editable content. Debounce URL changes so
  // typing a new address doesn't request each incomplete path.
  let imageTimer;
  function updateSample() {
    const social = editing.social != null;
    const sample = $('sample');
    const label = $('label').value.trim();
    if (social) {
      delete sample.dataset.style;
      sample.replaceChildren(icons[editing.social].cloneNode(true), label);
    } else {
      sample.dataset.style = $('details-form').elements.style.value;
      sample.textContent = label;
    }
    $('destination').textContent = social && $('hide').checked ? 'icon hidden on the homepage'
      : urlValue('href') || 'no destination link';
    const title = $('title').value.trim(), description = $('description').value.trim();
    $('hover-title').textContent = title;
    $('hover-desc').textContent = description;
    $('hover-copy').hidden = !title && !description;
    const image = $('hover-img'), src = urlValue('image');
    const usable = src && home.validUrl(src, true);
    const failed = image.dataset.request === src && image.hidden;
    $('hover-card').hidden = !title && !description && (!usable || failed);
    $('hover-empty').hidden = !$('hover-card').hidden;
    if (image.dataset.request === src) return;
    clearTimeout(imageTimer);
    image.dataset.request = src;
    image.hidden = !usable;
    image.removeAttribute('src');
    if (!usable) return;
    imageTimer = setTimeout(() => { image.src = src; }, 220);
  }
  $('hover-img').addEventListener('error', event => {
    if (!event.target.getAttribute('src')) return;
    event.target.hidden = true;
    $('hover-card').hidden = $('hover-copy').hidden;
    $('hover-empty').hidden = !$('hover-card').hidden;
    imageStatus('could not load that image. check the address or upload a file.', true);
  });
  $('details-form').addEventListener('input', event => {
    if (event.target === $('image')) imageStatus('');
    updateSample();
  });
  $('details').addEventListener('close', () => {
    clearTimeout(imageTimer);
    delete $('hover-img').dataset.request;
    $('hover-img').removeAttribute('src');
  });

  let uploadFile, uploading = false;
  $('choose-image').onclick = () => $('image-file').click();
  $('image-file').onchange = event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type) || !file.size || file.size > 15 * 1024 * 1024) {
      imageStatus('choose a JPEG, PNG, WebP, GIF or AVIF image up to 15 MB.', true);
      return;
    }
    uploadFile = file;
    $('upload-thumb').src = URL.createObjectURL(file);
    $('filename').textContent = file.name;
    $('upload-error').textContent = '';
    try { $('upload-token').value = sessionStorage.getItem(tokenKey) || ''; } catch {}
    $('upload').showModal();
    ($('upload-token').value ? $('upload-send') : $('upload-token')).focus();
  };
  $('upload').addEventListener('cancel', event => { if (uploading) event.preventDefault(); });
  $('upload').addEventListener('close', () => {
    URL.revokeObjectURL($('upload-thumb').src);
    $('upload-thumb').removeAttribute('src');
    $('upload-token').value = '';
    uploadFile = null;
  });
  $('upload-form').addEventListener('submit', async event => {
    event.preventDefault();
    const token = $('upload-token').value.trim();
    if (uploading || !uploadFile) return;
    if (!token) {
      $('upload-error').textContent = 'enter the CMS admin token.';
      return $('upload-token').focus();
    }
    uploading = true;
    $('upload-error').textContent = '';
    $('upload-send').textContent = 'uploading…';
    for (const field of $('upload-form').elements) field.disabled = true;
    try {
      const result = await window.JOHO_CMS.upload('resume', uploadFile, token);
      if (!result?.url || !home.validUrl(result.url, true)) throw new Error('the CMS did not return an image link.');
      try { sessionStorage.setItem(tokenKey, token); } catch {}
      $('image').value = result.url;
      $('image').setCustomValidity('');
      updateSample();
      imageStatus('image uploaded · apply to add it to this draft');
      $('upload').close();
    } catch (error) {
      if (error.message === 'admin token required') {
        try { sessionStorage.removeItem(tokenKey); } catch {}
        $('upload-error').textContent = 'the CMS rejected this token. check your CMS admin token and retry.';
      } else $('upload-error').textContent = error.message;
    } finally {
      uploading = false;
      for (const field of $('upload-form').elements) field.disabled = false;
      $('upload-send').textContent = 'upload image';
    }
  });

  $('details-form').addEventListener('submit', event => {
    event.preventDefault();
    const text = $('label').value.trim();
    if (!text) return $('label').focus();
    const part = {
      href: urlValue('href'), image: urlValue('image'), title: $('title').value.trim(),
      description: $('description').value.trim(), newTab: $('new-tab').checked
    };
    for (const key of ['href', 'image']) {
      if (!home.validUrl(part[key], key === 'image')) {
        $(key).setCustomValidity('Use a web address or a path on this site.');
        $(key).reportValidity();
        return;
      }
    }
    if (editing.social != null) {
      apply({ ...part, label: text, aria: text, hidden: $('hide').checked });
    } else {
      apply({ ...part, text, style: $('details-form').elements.style.value });
    }
  });
  for (const field of ['href','image']) {
    $(field).addEventListener('input', () => $(field).setCustomValidity(''));
  }
  $('remove').addEventListener('click', () => apply({ text: editing.part.text }));
  document.addEventListener('selectionchange', rememberSelection);
  $('highlight').addEventListener('mousedown', event => event.preventDefault());
  $('highlight').addEventListener('click', highlight);
  $('add').addEventListener('click', () => {
    change(() => data.bio.push([]));
    focusRow(data.bio.length - 1);
  });
  $('undo').addEventListener('click', () => step(past, future));
  $('redo').addEventListener('click', () => step(future, past));
  document.addEventListener('keydown', event => {
    if (document.querySelector('dialog[open]') || event.target === $('link-search') ||
        !(event.metaKey || event.ctrlKey)) return;
    const key = event.key.toLowerCase();
    if (key === 'z') {
      event.preventDefault();
      if (event.shiftKey) step(future, past);
      else step(past, future);
    }
    if (key === 'k' && selection) {
      event.preventDefault();
      highlight();
    }
  });

  const frame = $('viewer').querySelector('iframe');
  $('preview').addEventListener('click', () => {
    try { home.check(data); } catch (error) { return status(error.message, true); }
    $('viewer').showModal();
    frame.src = '/?home-preview';
  });
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.origin !== location.origin ||
        event.data !== 'joho:home-preview-ready' || !$('viewer').open) return;
    frame.contentWindow.JOHO_HOME.render(data);
  });
  $('viewer').addEventListener('close', () => frame.removeAttribute('src'));
  $('phone').addEventListener('click', () => {
    $('phone').setAttribute('aria-pressed', String(frame.classList.toggle('mobile')));
  });
  document.querySelectorAll('button.close').forEach(button => {
    button.addEventListener('click', () => button.closest('dialog').close());
  });

  $('publish').addEventListener('click', () => {
    $('error').textContent = '';
    $('backup').hidden = true;
    try { $('admin-token').value = sessionStorage.getItem(tokenKey) || ''; } catch {}
    $('confirm').showModal();
    $('admin-token').focus();
  });
  $('confirm').addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  $('publish-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    saving = true;
    const token = $('admin-token').value.trim();
    const submit = $('publish-form').querySelector('.primary');
    submit.textContent = 'publishing…';
    for (const field of event.currentTarget.elements) field.disabled = true;
    try {
      const saved = await home.save(data, token, revision);
      revision = saved.updatedAt;
      published = home.fingerprint(data);
      try { sessionStorage.setItem(tokenKey, token); } catch {}
      updateDraft();
      $('confirm').close();
      status('published to joho.studio');
    } catch (error) {
      $('backup').hidden = false;
      if (error.message === 'admin token required') {
        $('error').textContent = 'the CMS rejected this token. your edits are still here. check the CMS_ADMIN_TOKEN secret on the live joho-studio-api Worker and try again.';
        try { sessionStorage.removeItem(tokenKey); } catch {}
      } else {
        $('error').textContent = error.message;
      }
    } finally {
      saving = false;
      submit.textContent = 'publish to joho.studio';
      for (const field of $('publish-form').elements) field.disabled = false;
    }
  });

  async function init() {
    // A saved draft is recoverable even while live content is loading or offline.
    try {
      const local = JSON.parse(localStorage.getItem(draftKey));
      if (local?.data?.version === 1) {
        pendingDraft = local;
        $('download').disabled = false;
      }
    } catch {}
    const [response, record] = await Promise.all([fetch('/'), home.record()]);
    if (!response.ok) throw new Error('Could not load the homepage.');
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    icons = Array.from(doc.querySelectorAll('.social-icon-link svg'));
    data = record ? home.check(record.data) : home.readDefaults(doc);
    revision = record?.updatedAt || 0;
    published = home.fingerprint(data);
    draw();
    $('download').disabled = false;
    document.querySelector('.workspace').hidden = false;
    function startEditing() {
      pendingDraft = null;
      document.querySelector('.workspace').inert = false;
      $('preview').disabled = $('import').disabled = false;
      $('draft').hidden = true;
      status('up to date with the live site');
    }
    if (!pendingDraft || home.fingerprint(pendingDraft.data) === published) return startEditing();
    // Don't let even a single keystroke on a newly opened tab erase recovery data.
    document.querySelector('.workspace').inert = true;
    status('unpublished draft · restore it or download a copy before editing');
    const savedAt = pendingDraft.savedAt && new Date(pendingDraft.savedAt);
    const when = savedAt && Number.isFinite(savedAt.getTime())
      ? ' · ' + savedAt.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    $('draft-message').textContent = pendingDraft.revision === revision
      ? 'draft saved on this device' + when
      : 'the live page has changed since your last local draft. review before publishing.';
    $('draft').hidden = false;
    $('restore').onclick = () => {
      try {
        const restored = home.check(pendingDraft.data);
        if (restored.socials.length !== icons.length) throw new Error('this draft has a different set of social icons.');
        startEditing();
        change(() => { data = restored; });
      } catch (error) { status(error.message + ' download your draft for recovery.', true); }
    };
    $('discard').onclick = () => {
      if (!window.confirm('Discard your unpublished draft on this device?')) return;
      localStorage.removeItem(draftKey);
      startEditing();
    };
  }

  init().catch(error => status('could not load your page. ' + error.message + ' refresh to retry.', true));
})();
