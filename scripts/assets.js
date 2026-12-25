'use strict';

/*
 * Lume zero-dependency asset pipeline (CSS splitter + minifier, lexical JS minifier)
 * executed on Hexo `after_generate`.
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

function splitCss(src) {
  const buckets = new Map();
  const re = /\/\*\s*@split:\s*([a-z0-9_-]+)\s*\*\/([\s\S]*?)\/\*\s*@end-split\s*\*\//gi;
  const core = src.replace(re, function (match, name, body) {
    const key = String(name || '').toLowerCase();
    if (!key) return match;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(body);
    return '';
  });
  return { core: core, buckets: buckets };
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

const REGEX_PRE_PUNCT = new Set([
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
  '>'
]);

const MULTI_OPS = [
  '>>>=',
  '===',
  '!==',
  '>>>',
  '<<=',
  '>>=',
  '**=',
  '??=',
  '&&=',
  '||=',
  '...',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '??',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '|=',
  '^=',
  '<<',
  '>>',
  '**',
  '=>',
  '?.'
];

const NO_ASI_AFTER = new Set([
  '(', '[', '{', ',', ';', ':', '?', '.', '?.', '=>',
  '=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=', '**=', '&&=', '||=', '??=',
  '+', '-', '*', '/', '%', '**', '&', '|', '^', '~', '!', '<', '>', '<=', '>=',
  '==', '!=', '===', '!==', '&&', '||', '??', '<<', '>>', '>>>'
]);

const NO_ASI_AFTER_WORDS = new Set([
  'return', 'throw', 'break', 'continue', 'yield'
]);

const NO_ASI_BEFORE = new Set([
  ')', ']', '}', ',', ';', ':', '?', '.', '?.', '=>',
  '=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=', '**=', '&&=', '||=', '??=',
  '*', '%', '**', '&', '|', '^', '<', '>', '<=', '>=',
  '==', '!=', '===', '!==', '&&', '||', '??', '<<', '>>', '>>>'
]);

const IDENT_START = /[A-Za-z0-9_$]/;

function isWordChar(ch) {
  return !!ch && IDENT_START.test(ch);
}

function needSpaceBetween(prev, next) {
  if (!prev || !next) return false;
  const pv = prev.value;
  const nv = next.value;
  const pLast = pv[pv.length - 1];
  const nFirst = nv[0];

  // Keep space between identifier/keyword/number tokens (including word + regex-free cases)
  if ((isWordChar(pLast) || pLast === ')') && isWordChar(nFirst) && pLast !== ')') {
    return true;
  }
  if (isWordChar(pLast) && isWordChar(nFirst)) return true;

  // Prevent merging + + into ++, - - into --, / / into //, / * into /*
  if (pLast === '+' && nFirst === '+') return true;
  if (pLast === '-' && nFirst === '-') return true;
  if (pLast === '/' && (nFirst === '/' || nFirst === '*')) return true;

  // Prevent number literal dot ambiguity: `1 .toString()`
  if (prev.type === 'num' && nv === '.') return true;

  // Prevent `< !--` or `> =` etc. (already distinct tokens, safe guard for < and !)
  if (pLast === '<' && nFirst === '!') return true;
  if (pLast === '-' && nFirst === '>') return true;

  return false;
}

function tokenizeJs(src) {
  const len = src.length;
  const tokens = [];
  let i = 0;
  let hadNewline = false;
  let lastSig = null;
  const templateStack = [];

  function pushTok(type, value) {
    const tok = { type: type, value: value, nlBefore: hadNewline };
    tokens.push(tok);
    hadNewline = false;
    if (type !== 'comment') lastSig = tok;
  }

  function scanRegex() {
    let j = i + 1;
    let inClass = false;
    while (j < len) {
      const rc = src[j];
      if (rc === '\\') {
        j += 2;
        continue;
      }
      if (rc === '[') inClass = true;
      else if (rc === ']') inClass = false;
      else if (rc === '/' && !inClass) {
        j += 1;
        break;
      } else if (rc === '\n' || rc === '\r') {
        break;
      }
      j += 1;
    }
    while (j < len && /[a-z]/i.test(src[j])) j += 1;
    const raw = src.slice(i, j);
    i = j;
    pushTok('regex', raw);
  }

  function scanTemplateChunk(startIdx) {
    let j = startIdx;
    while (j < len) {
      const tc = src[j];
      if (tc === '\\') {
        j += 2;
        continue;
      }
      if (tc === '`') {
        const chunk = src.slice(startIdx - 1, j + 1);
        i = j + 1;
        pushTok('tpl', chunk);
        return;
      }
      if (tc === '$' && src[j + 1] === '{') {
        const head = src.slice(startIdx - 1, j + 2);
        i = j + 2;
        templateStack.push(0);
        pushTok('tpl_head', head);
        return;
      }
      j += 1;
    }
    const rest = src.slice(startIdx - 1);
    i = len;
    pushTok('tpl', rest);
  }

  function canStartRegex() {
    if (!lastSig) return true;
    if (lastSig.type === 'word') return REGEX_PRE_WORDS.has(lastSig.value);
    if (lastSig.type === 'punct') return REGEX_PRE_PUNCT.has(lastSig.value);
    if (lastSig.type === 'tpl_head') return true;
    return false;
  }

  while (i < len) {
    const ch = src[i];

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\f' || ch === '\v') {
      i += 1;
      continue;
    }
    if (ch === '\r') {
      if (src[i + 1] === '\n') i += 2;
      else i += 1;
      hadNewline = true;
      continue;
    }
    if (ch === '\n') {
      i += 1;
      hadNewline = true;
      continue;
    }

    // Comments
    if (ch === '/' && src[i + 1] === '/') {
      const nl = src.indexOf('\n', i + 2);
      if (nl === -1) break;
      i = nl;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      const keep = src[i + 2] === '!';
      const end = src.indexOf('*/', i + 2);
      if (end === -1) break;
      const block = src.slice(i, end + 2);
      if (keep) {
        pushTok('comment', block);
      } else if (block.indexOf('\n') !== -1 || block.indexOf('\r') !== -1) {
        hadNewline = true;
      }
      i = end + 2;
      continue;
    }

    // Strings
    if (ch === "'" || ch === '"') {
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
      const raw = src.slice(i, j);
      i = j;
      pushTok('str', raw);
      continue;
    }

    // Template literal start
    if (ch === '`') {
      scanTemplateChunk(i + 1);
      continue;
    }

    // Closing brace: check if closing a template expression ${...}
    if (ch === '}' && templateStack.length > 0) {
      const depth = templateStack[templateStack.length - 1];
      if (depth === 0) {
        templateStack.pop();
        scanTemplateChunk(i + 1);
        continue;
      }
      templateStack[templateStack.length - 1] = depth - 1;
      i += 1;
      pushTok('punct', '}');
      continue;
    }

    if (ch === '{' && templateStack.length > 0) {
      templateStack[templateStack.length - 1] += 1;
      i += 1;
      pushTok('punct', '{');
      continue;
    }

    // Regex literal
    if (ch === '/' && canStartRegex()) {
      scanRegex();
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let j = i + 1;
      while (j < len && /[0-9a-fA-FxXoObB._n]/.test(src[j])) j += 1;
      if ((src[j - 1] === 'e' || src[j - 1] === 'E') && (src[j] === '+' || src[j] === '-')) {
        j += 1;
        while (j < len && /[0-9]/.test(src[j])) j += 1;
      }
      const num = src.slice(i, j);
      i = j;
      pushTok('num', num);
      continue;
    }

    // Identifiers / keywords
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < len && IDENT_START.test(src[j])) j += 1;
      const word = src.slice(i, j);
      i = j;
      pushTok('word', word);
      continue;
    }

    // Multi-char operators
    let matchedOp = '';
    for (let k = 0; k < MULTI_OPS.length; k += 1) {
      const op = MULTI_OPS[k];
      if (src.startsWith(op, i)) {
        matchedOp = op;
        break;
      }
    }
    if (matchedOp) {
      i += matchedOp.length;
      pushTok('punct', matchedOp);
      continue;
    }

    i += 1;
    pushTok('punct', ch);
  }

  return tokens;
}

function canJoinAcrossNewline(prev, next) {
  if (!prev || !next) return true;
  if (prev.type === 'comment' || next.type === 'comment') return false;
  if (prev.type === 'tpl_head' || next.type === 'tpl_tail') return true;
  if (prev.type === 'word' && NO_ASI_AFTER_WORDS.has(prev.value)) return false;
  if (prev.type === 'punct' && (prev.value === '++' || prev.value === '--')) return false;
  if (next.type === 'punct' && (next.value === '++' || next.value === '--')) return false;
  if (next.type === 'punct' && (next.value === '(' || next.value === '[')) return false;
  if (next.type === 'punct' && (next.value === '+' || next.value === '-')) return false;
  if (next.type === 'tpl' || next.type === 'tpl_head' || next.type === 'regex') return false;
  if (prev.type === 'punct' && NO_ASI_AFTER.has(prev.value)) return true;
  if (next.type === 'punct' && NO_ASI_BEFORE.has(next.value)) return true;
  if (prev.value === ';' || prev.value === '{' || next.value === '}') return true;
  if (prev.value === '}' && next.type === 'word' && (next.value === 'else' || next.value === 'catch' || next.value === 'finally')) return true;
  return false;
}

function minifyJs(src) {
  const tokens = tokenizeJs(src);
  let out = '';
  let prev = null;

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (prev) {
      if (tok.nlBefore && !canJoinAcrossNewline(prev, tok)) {
        out += '\n';
      } else if (needSpaceBetween(prev, tok)) {
        out += ' ';
      }
    }
    out += tok.value;
    prev = tok;
  }

  return out.trim() + '\n';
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
        const split = splitCss(src);
        route.set(routePath, minifyCss(split.core));
        split.buckets.forEach(function (chunks, name) {
          route.set('css/lume-' + name + '.css', minifyCss(chunks.join('\n')));
        });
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
