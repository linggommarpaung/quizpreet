// client/src/components/ui/RichMathContent.jsx
// Komponen bersama untuk merender konten HTML yang sudah disanitasi DOMPurify,
// menyisipkan media bab melalui placeholder {nama_medianya} (gambar/webp/video),
// sekaligus memproses rumus matematika LaTeX/KaTeX (inline & display).

import React, { useMemo, useEffect, useRef } from 'react';
import DOMPurify from 'dompurify';
import renderMathInElement from 'katex/contrib/auto-render';
import styles from './RichMathContent.module.css';

const ALLOWED_TAGS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'mark', 'small', 'sub', 'sup',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'blockquote', 'pre', 'code', 'kbd', 'samp',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
  'div', 'span', 'section', 'article', 'header', 'main', 'aside',
  'a', 'img', 'figure', 'figcaption', 'video', 'source',
  'details', 'summary', 'abbr', 'cite', 'q', 'time',
];

const ALLOWED_ATTR = [
  'href', 'title', 'target', 'rel',
  'src', 'alt', 'width', 'height', 'loading',
  'controls', 'preload', 'playsinline', 'poster',
  'colspan', 'rowspan', 'scope', 'align', 'valign',
  'style', 'class', 'id', 'start', 'type', 'open',
];

const FORBID_TAGS = [
  'script', 'style', 'iframe', 'object', 'embed',
  'form', 'input', 'button', 'textarea', 'select',
  'meta', 'link', 'base',
];

const FORBID_ATTR = [
  'onerror', 'onload', 'onclick', 'onmouseover',
  'onfocus', 'onblur', 'onchange', 'onsubmit', 'formaction',
];

const MATH_DELIMITERS = [
  { left: '$$', right: '$$', display: true },
  { left: '\\[', right: '\\]', display: true },
  { left: '\\(', right: '\\)', display: false },
  { left: '$', right: '$', display: false },
];

const SKIP_MEDIA_TAGS = new Set([
  'CODE', 'PRE', 'SCRIPT', 'STYLE', 'TEXTAREA', 'OPTION',
]);

const IS_SAFE_HREF = (url) => {
  if (!url) return false;
  const trimmed = String(url).trim().toLowerCase();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('/')
  );
};

const IS_SAFE_MEDIA_URL = (url) => {
  if (!url) return false;
  const trimmed = String(url).trim().toLowerCase();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/')
  );
};

let hookInstalled = false;
const ensureSanitizeHooks = () => {
  if (hookInstalled || typeof DOMPurify.addHook !== 'function') return;
  hookInstalled = true;

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href');
      if (!IS_SAFE_HREF(href)) {
        node.removeAttribute('href');
      } else if (/^https?:\/\//i.test(href)) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }

    if (node.tagName === 'IMG' || node.tagName === 'VIDEO' || node.tagName === 'SOURCE') {
      const src = node.getAttribute('src');
      if (!IS_SAFE_MEDIA_URL(src)) {
        node.removeAttribute('src');
      } else if (node.tagName === 'IMG') {
        node.setAttribute('loading', 'lazy');
      }
    }
  });
};

const HAS_HTML_TAG = /<\/?[a-z][\s\S]*>/i;
const PLACEHOLDER_REGEX = /\{([a-zA-Z0-9_-]+)\}/g;

const escapeHtml = (str) =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatContentToHtml = (raw, inline = false) => {
  const text = String(raw ?? '').trim();
  if (!text) return inline ? '' : '<p>Konten materi belum tersedia.</p>';

  if (inline) {
    return HAS_HTML_TAG.test(text)
      ? text
      : escapeHtml(text).replace(/\n/g, '<br />');
  }

  if (HAS_HTML_TAG.test(text)) {
    return text;
  }

  return text
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br />')}</p>`)
    .join('');
};

const createMediaElement = (media) => {
  const figure = document.createElement('figure');
  figure.className = styles.mediaFigure;

  const isVideo =
    media.kind === 'video' || String(media.contentType || '').startsWith('video/');

  if (isVideo) {
    const video = document.createElement('video');
    video.className = styles.mediaVideo;
    video.controls = true;
    video.preload = 'metadata';
    video.setAttribute('playsinline', '');

    const source = document.createElement('source');
    source.src = media.url;
    if (media.contentType) {
      source.type = media.contentType;
    }
    video.appendChild(source);
    figure.appendChild(video);
  } else {
    const img = document.createElement('img');
    img.className = styles.mediaImage;
    img.src = media.url;
    img.alt = media.nama || 'Media materi';
    img.loading = 'lazy';
    figure.appendChild(img);
  }

  return figure;
};

const injectMediaPlaceholders = (rootEl, mediaMap) => {
  if (!rootEl || mediaMap.size === 0) return;

  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
  const textNodes = [];
  let node = walker.nextNode();
  while (node) {
    const parent = node.parentElement;
    if (parent && !SKIP_MEDIA_TAGS.has(parent.tagName) && !parent.closest('code, pre')) {
      if (node.nodeValue && node.nodeValue.includes('{')) {
        textNodes.push(node);
      }
    }
    node = walker.nextNode();
  }

  textNodes.forEach((textNode) => {
    const text = textNode.nodeValue || '';
    PLACEHOLDER_REGEX.lastIndex = 0;

    let match;
    let lastIndex = 0;
    let hasReplacement = false;
    const fragment = document.createDocumentFragment();

    while ((match = PLACEHOLDER_REGEX.exec(text)) !== null) {
      const key = match[1].toLowerCase();
      const media = mediaMap.get(key);
      if (!media || !IS_SAFE_MEDIA_URL(media.url)) {
        continue;
      }

      hasReplacement = true;
      if (match.index > lastIndex) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      fragment.appendChild(createMediaElement(media));
      lastIndex = match.index + match[0].length;
    }

    if (!hasReplacement) return;

    if (lastIndex < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    const parent = textNode.parentNode;
    // Jika <p> hanya berisi 1 placeholder media, ganti <p> agar struktur HTML tetap valid
    if (
      parent &&
      parent.tagName === 'P' &&
      parent.childNodes.length === 1 &&
      fragment.childNodes.length === 1
    ) {
      parent.replaceWith(fragment);
    } else if (parent) {
      parent.replaceChild(fragment, textNode);
    }
  });
};

const RichMathContent = ({
  content,
  mediaList = [],
  inline = false,
  className = '',
  style,
}) => {
  const containerRef = useRef(null);

  const sanitizedHtml = useMemo(() => {
    ensureSanitizeHooks();
    const prepared = formatContentToHtml(content, inline);
    return DOMPurify.sanitize(prepared, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      FORBID_TAGS,
      FORBID_ATTR,
      ALLOW_DATA_ATTR: false,
    });
  }, [content, inline]);

  const mediaMap = useMemo(() => {
    const map = new Map();
    if (!Array.isArray(mediaList)) return map;
    mediaList.forEach((item) => {
      if (item && item.nama && item.url) {
        map.set(String(item.nama).trim().toLowerCase(), item);
      }
    });
    return map;
  }, [mediaList]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = sanitizedHtml;

    // 1. Ganti placeholder {nama_medianya} secara aman di node teks
    if (mediaMap.size > 0) {
      injectMediaPlaceholders(el, mediaMap);
    }

    // 2. Render rumus matematika KaTeX
    try {
      renderMathInElement(el, {
        delimiters: MATH_DELIMITERS,
        throwOnError: false,
        trust: false,
        strict: 'ignore',
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
      });
    } catch (err) {
      console.error('Gagal memproses rumus KaTeX:', err);
    }
  }, [sanitizedHtml, mediaMap]);

  const Tag = inline ? 'span' : 'div';
  return (
    <Tag
      ref={containerRef}
      className={`${inline ? styles.inlineMath : styles.mathRoot} ${className}`.trim()}
      style={style}
    />
  );
};

export default RichMathContent;
