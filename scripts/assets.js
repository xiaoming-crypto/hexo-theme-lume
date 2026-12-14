'use strict';

/*
 * Lume zero-dependency asset minifier (CSS + JS) executed on Hexo `after_generate`.
 * Operates strictly on build output routes so theme source stays readable.
 */

function readRouteText(route, routePath) {
  const stream = route.get(routePath);
  if (!stream) return Promise.resolve(null);
  if (typeof stream === 'string') return Promise.resolve(stream);
  if (Buffer.isBuffer(stream)) return Promise.resolve(stream.toString('utf8'));

  return new Promise(function (resolve, reject) {
    const chunks = [];
    stream.on('data', function (chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    stream.on('end', function () {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    stream.on('error', reject);
  });
}

function minifyCss(src) {
  const len = src.length;
  let out = '';
  let i = 0;
  let inQuote = '';
  let inUrl = false;
  let lastSpace = false;

  while (i < len) {
    const ch = src[i];

    if (inQuote) {
      out += ch;
      if (ch === '\\' && i + 1 < len) {
        out += src[i + 1];
        i += 2;
        continue;
      }
      if (ch === inQuote) inQuote = '';
      i += 1;
      lastSpace = false;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inQuote = ch;
      out += ch;
      i += 1;
      lastSpace = false;
      continue;
    }

    if (inUrl) {
      out += ch;
      if (ch === '\\' && i + 1 < len) {
        out += src[i + 1];
        i += 2;
        continue;
      }
      if (ch === ')') inUrl = false;
      i += 1;
      lastSpace = false;
      continue;
    }

    if (ch === '/' && src[i + 1] === '*') {
      const keep = src[i + 2] === '!';
      const end = src.indexOf('*/', i + 2);
      if (end === -1) break;
      if (keep) {
        out += src.slice(i, end + 2);
        lastSpace = false;
      }
      i = end + 2;
      continue;
    }

    if (
      (ch === 'u' || ch === 'U') &&
      src.slice(i, i + 4).toLowerCase() === 'url('
    ) {
      const prev = i > 0 ? src[i - 1] : '';
      if (!/[A-Za-z0-9_-]/.test(prev)) {
        inUrl = true;
        out += src.slice(i, i + 4);
        i += 4;
        lastSpace = false;
        continue;
      }
    }

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f') {
      if (!lastSpace && out.length > 0) {
        const tail = out[out.length - 1];
        if (tail !== '{' && tail !== '}' && tail !== ';' && tail !== ',' && tail !== ':') {
          out += ' ';
          lastSpace = true;
        }
      }
      i += 1;
      continue;
    }

    if (ch === '{' || ch === '}' || ch === ';' || ch === ',') {
      if (out.endsWith(' ')) out = out.slice(0, -1);
      if (ch === '}' && out.endsWith(';')) out = out.slice(0, -1);
      out += ch;
      lastSpace = false;
      i += 1;
      continue;
    }

    out += ch;
    lastSpace = false;
    i += 1;
  }

  return out.trim();
}

const REGEX_PRE_WORDS = new Set([
  'return',
  'throw',
  'case',
  'delete',
  'typeof',
  'void',
  'in',
  'instanceof',
  'new',
  'else',
  'do',
  'yield',
  'await',
  'of'
]);

const REGEX_PRE_CHARS = new Set([
  '',
  '(',
  ',',
  '=',
  ':',
  '[',
  '!',
  '&',
  '|',
  '?',
  ';',
  '{',
  '}',
  '~',
  '^',
  '+',
  '-',
  '*',
  '%',
  '<',
  '>',
  '\n'
]);

function canPrecedeRegex(prevChar, prevWord) {
  if (REGEX_PRE_WORDS.has(prevWord)) return true;
  return REGEX_PRE_CHARS.has(prevChar);
}

function minifyJs(src) {
  const len = src.length;
  let stripped = '';
  let i = 0;
  let prevChar = '';
  let prevWord = '';

  function scanWord(pos) {
    let s = '';
    while (pos >= 0 && /[A-Za-z0-9_$]/.test(src[pos])) {
      s = src[pos] + s;
      pos -= 1;
    }
    return s;
  }

  while (i < len) {
    const ch = src[i];

    if (ch === "'" || ch === '"' || ch === '`') {
      const q = ch;
      let j = i + 1;
      while (j < len) {
        if (src[j] === '\\') {
          j += 2;
          continue;
        }
        if (src[j] === q) {
          j += 1;
          break;
        }
        j += 1;
      }
      stripped += src.slice(i, j);
      prevChar = q;
      prevWord = '';
      i = j;
      continue;
    }

    if (ch === '/') {
      const next = src[i + 1];
      if (next === '/') {
        const nl = src.indexOf('\n', i + 2);
        if (nl === -1) break;
        i = nl;
        continue;
      }
      if (next === '*') {
        const keep = src[i + 2] === '!';
        const end = src.indexOf('*/', i + 2);
        if (end === -1) break;
        const block = src.slice(i, end + 2);
        if (keep) {
          stripped += block;
        } else if (block.indexOf('\n') !== -1) {
          stripped += '\n';
        } else {
          stripped += ' ';
        }
        i = end + 2;
        continue;
      }
      if (canPrecedeRegex(prevChar, prevWord)) {
        let j = i + 1;
        let inClass = false;
        while (j < len) {
          const rc = src[j];
          if (rc === '\\') {
            j += 2;
            continue;
          }
          if (rc === '[') {
            inClass = true;
          } else if (rc === ']') {
            inClass = false;
          } else if (rc === '/' && !inClass) {
            j += 1;
            break;
          } else if (rc === '\n' || rc === '\r') {
            break;
          }
          j += 1;
        }
        while (j < len && /[a-z]/i.test(src[j])) j += 1;
        stripped += src.slice(i, j);
        prevChar = '/';
        prevWord = '';
        i = j;
        continue;
      }
    }

    if (ch === ' ' || ch === '\t') {
      let j = i + 1;
      while (j < len && (src[j] === ' ' || src[j] === '\t')) j += 1;
      const lastOut = stripped.length ? stripped[stripped.length - 1] : '';
      const nextCh = j < len ? src[j] : '';
      if (lastOut && lastOut !== '\n' && nextCh && nextCh !== '\n' && nextCh !== '\r') {
        stripped += ' ';
      }
      i = j;
      continue;
    }

    if (ch === '\r') {
      i += 1;
      continue;
    }

    stripped += ch;
    if (ch === '\n') {
      prevChar = '\n';
      prevWord = '';
    } else if (/[A-Za-z0-9_$]/.test(ch)) {
      prevChar = ch;
      prevWord = scanWord(i);
    } else {
      prevChar = ch;
      prevWord = '';
    }
    i += 1;
  }

  return stripped
    .split('\n')
    .map(function (line) {
      return line.trim();
    })
    .filter(Boolean)
    .join('\n') + '\n';
}

const TARGET_CSS = ['css/lume.css'];
const TARGET_JS = [
  'js/fluid.js',
  'js/app.js',
  'js/extras.js',
  'js/music.js',
  'js/friends.js'
];

hexo.extend.filter.register('after_generate', function () {
  const route = this.route;
  if (!route) return Promise.resolve();

  const tasks = [];

  TARGET_CSS.forEach(function (routePath) {
    if (!route.get(routePath)) return;
    tasks.push(
      readRouteText(route, routePath).then(function (src) {
        if (!src) return;
        route.set(routePath, minifyCss(src));
      })
    );
  });

  TARGET_JS.forEach(function (routePath) {
    if (!route.get(routePath)) return;
    tasks.push(
      readRouteText(route, routePath).then(function (src) {
        if (!src) return;
        route.set(routePath, minifyJs(src));
      })
    );
  });

  return Promise.all(tasks);
});
