(function () {
  'use strict';

  // The live Worker already supports single-page records in this collection.
  // Only the "page" slug belongs to the résumé. The home record contains no HTML.
  const collection = 'resume';
  const slug = 'homepage';
  const styles = ['highlight', 'underline', 'plain'];

  // The static markup and the editor can serialize link fields in different
  // orders. Compare their values without changing the order of lines or words.
  function fingerprint(data) {
    return JSON.stringify(data, (_, value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
      return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
    });
  }

  function validUrl(value, image = false) {
    if (!value) return true;
    if (typeof value !== 'string' || /[\x00-\x1f\\]/.test(value) || value.startsWith('//')) return false;
    try {
      const url = new URL(value, location.href);
      return ['https:', 'http:'].includes(url.protocol) ||
        (!image && ['mailto:', 'tel:'].includes(url.protocol));
    } catch {
      return false;
    }
  }

  function check(data) {
    function checkLink(item) {
      for (const key of ['href', 'title', 'description', 'image', 'label', 'aria']) {
        if (item[key] != null && typeof item[key] !== 'string') throw new Error('Invalid link details.');
      }
      if (!validUrl(item.href) || !validUrl(item.image, true)) throw new Error('Check the link or image URL.');
    }
    if (data?.version !== 1 || !Array.isArray(data.socials) || !Array.isArray(data.bio)) {
      throw new Error('Unrecognized homepage content.');
    }
    data.socials.forEach(checkLink);
    for (const line of [data.tagline, ...data.bio, data.credit]) {
      if (!Array.isArray(line)) throw new Error('Invalid homepage line.');
      for (const part of line) {
        if (typeof part.text !== 'string' || (part.style && !styles.includes(part.style))) {
          throw new Error('Invalid text or highlight.');
        }
        checkLink(part);
      }
    }
    if (JSON.stringify(data).length > 50000) throw new Error('This page is too long for the CMS. Shorten the text or links.');
    return data;
  }

  // Read the original static markup as the first editable version. This keeps
  // the no-JS fallback, including the six inline SVGs, as the single source.
  function readDefaults(root) {
    function link(el) {
      return {
        href: el.getAttribute('href') || '', newTab: el.target === '_blank',
        title: el.dataset.previewTitle || '', description: el.dataset.previewDesc || '',
        image: el.dataset.previewImg || ''
      };
    }
    function line(el) {
      const parts = [];
      for (const node of el.childNodes) {
        const text = node.textContent.replace(/\s+/g, ' ');
        if (node.nodeName === 'A') {
          const style = node.classList.contains('home-tagline-link') ? 'underline'
            : node.classList.contains('home-bio-link') ? 'highlight' : 'plain';
          parts.push({ text, style, ...link(node) });
        } else {
          const last = parts.at(-1);
          if (last && !last.style) last.text += text;
          else parts.push({ text });
        }
      }
      if (parts.length) {
        parts[0].text = parts[0].text.trimStart();
        parts.at(-1).text = parts.at(-1).text.trimEnd();
      }
      return parts.filter(part => part.text);
    }
    return {
      version: 1,
      socials: Array.from(root.querySelectorAll('.social-icon-link'), el => ({
        ...link(el), label: el.dataset.label, aria: el.getAttribute('aria-label'), hidden: false
      })),
      tagline: line(root.querySelector('.home-tagline')),
      bio: Array.from(root.querySelectorAll('.home-bio-list li'), line),
      credit: line(root.querySelector('.home-credit'))
    };
  }

  function applyLink(el, item) {
    if (item.href) el.setAttribute('href', item.href);
    else el.removeAttribute('href');
    if (item.newTab && item.href) {
      el.target = '_blank';
      el.rel = 'noopener noreferrer';
    } else el.removeAttribute('target');
    el.dataset.previewTitle = item.title || '';
    el.dataset.previewDesc = item.description || '';
    el.dataset.previewImg = item.image || '';
    if (!item.href && (item.title || item.description || item.image)) el.tabIndex = 0;
  }

  function renderLine(el, parts) {
    el.replaceChildren();
    for (const part of parts) {
      if (!part.style) {
        el.append(part.text);
        continue;
      }
      const item = document.createElement(part.href ? 'a' : 'span');
      item.textContent = part.text;
      item.className = 'home-bio-link';
      if (part.style === 'underline') item.classList.add('home-tagline-link');
      if (part.style === 'plain') item.classList.add('home-plain-link');
      applyLink(item, part);
      el.append(item);
    }
  }

  function render(data) {
    check(data);
    const root = document.querySelector('#home-overlay');
    const icons = root.querySelectorAll('.social-icon-link');
    if (data.socials.length !== icons.length) throw new Error('Check the homepage social icons.');
    icons.forEach((el, i) => {
      const item = data.socials[i];
      applyLink(el, item);
      el.setAttribute('aria-label', item.aria || item.label);
      el.dataset.label = item.label;
      el.style.display = item.hidden ? 'none' : '';
    });
    root.querySelector('.home-socials').style.display = data.socials.every(item => item.hidden) ? 'none' : '';
    for (const key of ['tagline', 'credit']) {
      const el = root.querySelector('.home-' + key);
      renderLine(el, data[key]);
      el.hidden = !el.textContent.trim();
    }
    const list = root.querySelector('.home-bio-list');
    list.replaceChildren();
    for (const line of data.bio) {
      const row = document.createElement('li');
      const text = document.createElement('span');
      renderLine(text, line);
      if (!text.textContent.trim()) continue;
      row.append(text);
      list.append(row);
    }
    document.dispatchEvent(new Event('joho:home-rendered'));
  }

  async function record(token, cache = false) {
    const rows = await window.JOHO_CMS.list(collection, { drafts: !!token, token, cache });
    return rows.find(item => item.slug === slug);
  }

  async function save(data, token, revision) {
    if (!token) throw new Error('Enter your CMS admin token.');
    check(data);
    const existing = await record(token);
    if ((existing?.updatedAt || 0) !== revision) {
      throw new Error('The published page changed. Reload and review it before publishing.');
    }
    const saved = await window.JOHO_CMS.save(collection, {
      id: existing?.id, slug, data, published: true, sortOrder: 1
    }, token);
    if (saved?.slug !== slug || !saved.published || !saved.updatedAt ||
        fingerprint(saved.data) !== fingerprint(data)) {
      throw new Error('The CMS did not confirm this version. Download your draft before trying again.');
    }
    return saved;
  }

  async function load() {
    try {
      // The record player shares this request with the page copy.
      window.JOHO_HOME.liveRecords = window.JOHO_CMS.list(collection);
      const rows = await window.JOHO_HOME.liveRecords;
      const page = rows.find(row => row.slug === slug);
      if (page) render(page.data);
    } catch {
      // Keep the complete static homepage if the CMS is offline or malformed.
    }
  }

  window.JOHO_HOME = { check, validUrl, fingerprint, readDefaults, record, render, load, save };
})();
