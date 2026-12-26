import { describe, expect, it } from 'vitest';

/**
 * Every shader of the 3D journey is read here, as text, for the things whose
 * result GLSL leaves undefined. A desktop happens to answer them kindly. A phone
 * does not: Safari on an iPhone gives "not a number" for the power of a negative
 * number, and a few such pixels were enough for the bloom to wash the whole
 * picture out to white (December 2026). With multisampling a value that runs
 * from 0 to 1 over a triangle is read outside it at the edges, so a varying is
 * never inside its range by itself: the guard has to be written in the call.
 *
 * What cannot be judged from the text is not judged: a `smoothstep` whose edges
 * are expressions, `normalize`, `atan` with two arguments and divisions were
 * read by hand when these rules were written.
 */
const sources = import.meta.glob<string>('../**/*.ts', { query: '?raw', import: 'default', eager: true });

/** Where the template that opens at `start` closes. Holes may hold templates of their own. */
const endOfTemplate = (source: string, start: number): number => {
  let i = start + 1;
  while (i < source.length && source[i] !== '`') {
    if (source[i] === '\\') i += 2;
    else if (source[i] === '$' && source[i + 1] === '{') i = endOfHole(source, i + 2);
    else i += 1;
  }
  return i;
};

/** Just past the `}` that closes the `${` whose inside begins at `from`. */
const endOfHole = (source: string, from: number): number => {
  let depth = 1;
  let i = from;
  while (i < source.length && depth > 0) {
    const c = source[i];
    if (c === '`') i = endOfTemplate(source, i);
    else if (c === "'" || c === '"') {
      i += 1;
      while (i < source.length && source[i] !== c) i += source[i] === '\\' ? 2 : 1;
    } else if (c === '{') depth += 1;
    else if (c === '}') depth -= 1;
    i += 1;
  }
  return i;
};

/** The template literals of a file, with the line each starts on. `${…}` stays as text. */
const templates = (source: string) => {
  const found: Array<{ text: string; line: number }> = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (c === '/' && source[i + 1] === '/') {
      const end = source.indexOf('\n', i);
      if (end < 0) break;
      i = end;
    } else if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i);
      if (end < 0) break;
      i = end + 2;
    } else if (c === "'" || c === '"') {
      i += 1;
      while (i < source.length && source[i] !== c && source[i] !== '\n') i += source[i] === '\\' ? 2 : 1;
      i += 1;
    } else if (c === '`') {
      const end = endOfTemplate(source, i);
      found.push({ text: source.slice(i + 1, end), line: source.slice(0, i).split('\n').length });
      i = end + 1;
    } else i += 1;
  }
  return found;
};

const looksLikeGlsl = (text: string) =>
  /gl_FragColor|gl_Position|\buniform\s|\bvarying\s|\bvec[234]\s*\(|\bfloat\s+\w+\s*[=(]/.test(text);

/** The arguments of the call whose parenthesis opens at `open`. */
const args = (text: string, open: number) => {
  const out: string[] = [];
  let depth = 0;
  let from = open + 1;
  for (let i = open; i < text.length; i += 1) {
    const c = text[i];
    if (c === '(' || c === '[' || c === '{') depth += 1;
    else if (c === ')' || c === ']' || c === '}') {
      depth -= 1;
      if (depth === 0) {
        out.push(text.slice(from, i).trim());
        return out;
      }
    } else if (c === ',' && depth === 1) {
      out.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  return out;
};

const NUMBER = /^-?\d*\.?\d+(e-?\d+)?$/;

/** The whole argument is one call of `names`, as in `max(x, 0.0)`: nothing before it, nothing after. */
const isCallOf = (argument: string, names: readonly string[]) => {
  const open = argument.indexOf('(');
  if (open < 0 || !names.includes(argument.slice(0, open).trim())) return false;
  let depth = 0;
  for (let i = open; i < argument.length; i += 1) {
    if (argument[i] === '(') depth += 1;
    else if (argument[i] === ')') {
      depth -= 1;
      if (depth === 0) return i === argument.length - 1;
    }
  }
  return false;
};

/** `x - 0.02`, `x + 0.07`: the same thing moved by a number. */
const moved = (argument: string) => {
  const m = argument.match(/^(.*\S)\s*([+-])\s*(\d*\.?\d+)$/);
  return m ? { base: m[1], by: (m[2] === '-' ? -1 : 1) * Number(m[3]) } : { base: argument, by: 0 };
};

/** True or false where the text says it; null where the edges are expressions. */
const rises = (low: string, high: string): boolean | null => {
  if (NUMBER.test(low) && NUMBER.test(high)) return Number(low) < Number(high);
  const a = moved(low);
  const b = moved(high);
  if (a.base === b.base) return a.by < b.by;
  return null;
};

/**
 * The least the argument can be, where the text says it: a number, `abs(…)`,
 * `max(…)` with a number in it, `clamp(…)` by its floor. Null where it does not:
 * the name of a call alone is no guard.
 */
const floorOf = (argument: string): number | null => {
  if (NUMBER.test(argument)) return Number(argument);
  if (isCallOf(argument, ['abs'])) return 0;
  const inner = args(argument, argument.indexOf('('));
  if (isCallOf(argument, ['clamp'])) return NUMBER.test(inner[1] ?? '') ? Number(inner[1]) : null;
  const numbers = inner.filter((text) => NUMBER.test(text)).map(Number);
  return isCallOf(argument, ['max']) && numbers.length > 0 ? Math.max(...numbers) : null;
};

export const brokenRules = (file: string, source: string) => {
  const broken: string[] = [];
  for (const { text, line } of templates(source)) {
    if (!looksLikeGlsl(text)) continue;
    const at = (index: number) => `${file}:${line + text.slice(0, index).split('\n').length - 1}`;
    for (const m of text.matchAll(/\b(smoothstep|pow|sqrt|inversesqrt|log2?|acos|asin)\s*\(/g)) {
      const name = m[1];
      const a = args(text, m.index + m[0].length - 1);
      const call = `${name}(${a.join(', ')})`;
      if (name === 'smoothstep') {
        if (a.length === 3 && rises(a[0], a[1]) === false) broken.push(`${at(m.index)} the edges do not rise: ${call}`);
      } else if (name === 'acos' || name === 'asin') {
        if (!isCallOf(a[0], ['clamp'])) broken.push(`${at(m.index)} the argument can leave -1..1: ${call}`);
      } else {
        // A logarithm and an inverse root are undefined at zero as well.
        const least = floorOf(a[0]);
        const atZero = name === 'pow' || name === 'sqrt';
        if (least === null || least < 0 || (least === 0 && !atZero)) {
          broken.push(`${at(m.index)} the ${name === 'pow' ? 'base' : 'argument'} can be ${atZero ? 'negative' : 'zero or less'}: ${call}`);
        }
        // Zero to a power that is not above zero is undefined as well.
        if (name === 'pow' && NUMBER.test(a[1]) && Number(a[1]) <= 0) {
          broken.push(`${at(m.index)} the exponent is not above zero: ${call}`);
        }
      }
    }
    for (const m of text.matchAll(/gl_PointSize\s*=([^;]*);/g)) {
      if (/(^|[?:])\s*0\.0\s*(:|$)/.test(m[1].trim())) {
        broken.push(`${at(m.index)} a point of size 0 is still drawn, one pixel wide: gl_PointSize =${m[1]}`);
      }
    }
  }
  return broken;
};

describe('what a shader may ask of a GPU', () => {
  const glsl = (body: string) => `const shader = \`uniform float uA; void main() { ${body} gl_FragColor = vec4(1.0); }\`;`;

  it('finds the things it is here for', () => {
    expect(brokenRules('a.ts', glsl('float f = smoothstep(1.0, 0.0, uA);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = smoothstep(uA, uA - 0.2, 0.5);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = smoothstep(0.5, 0.5, uA);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = pow(1.0 - uA, 1.3);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = pow(max(uA, 0.0) - 1.0, 1.3);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = sqrt(1.0 - uA * uA);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = acos(uA);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('gl_PointSize = uA < 0.0 ? 0.0 : 4.0;'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = pow(1.0 - uA, ${POWER});'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = pow(clamp(uA, -1.0, 1.0), 2.0);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = pow(max(uA, -1.0), 2.0);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = pow(max(uA, 0.0), -1.0);'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = inversesqrt(max(uA, 0.0));'))).toHaveLength(1);
    expect(brokenRules('a.ts', glsl('float f = log(abs(uA));'))).toHaveLength(1);
  });

  it('lets the guarded forms through', () => {
    const fine = [
      'float f = 1.0 - smoothstep(0.0, 1.0, uA);',
      'float f = smoothstep(uA - 0.05, uA + 0.55, 0.5);',
      'float f = pow(max(1.0 - uA, 0.0), 1.3);',
      'float f = pow(clamp(1.0 - uA, 0.0, 1.0), ${POWER});',
      'float f = sqrt(max(1.0 - uA * uA, 0.0));',
      'float f = acos(clamp(uA, -1.0, 1.0));',
      'gl_PointSize = min(4.0 * uA, 160.0);',
      'float f = pow(2.0, uA);',
      'float f = log(max(uA, 0.0001));',
      'float f = sqrt(clamp(uA, 0.0, 1.0));'
    ];
    for (const body of fine) expect(brokenRules('a.ts', glsl(body)), body).toEqual([]);
  });

  it('keeps its place in a shader built from pieces', () => {
    const source =
      'const shader = (on: boolean) => `uniform float uA; void main() { ${on ? `if (uA > 0.0) { discard; }` : \'\'} float f = pow(uA, 2.0); gl_FragColor = vec4(f); }`;';
    expect(brokenRules('a.ts', source)).toHaveLength(1);
  });

  it('reads past comments and plain strings to the shader', () => {
    const source = "// it's a `tick` in a comment\nconst a = 'pow(x, 2.0)';\n" + glsl('float f = pow(uA, 2.0);');
    expect(brokenRules('a.ts', source)).toEqual(['a.ts:3 the base can be negative: pow(uA, 2.0)']);
  });

  it('holds in every shader of the journey', () => {
    const files = Object.entries(sources).filter(([file]) => !file.endsWith('.test.ts'));
    expect(files.length).toBeGreaterThan(150);
    const shaders = files.filter(([, source]) => templates(source).some(({ text }) => looksLikeGlsl(text)));
    expect(shaders.length).toBeGreaterThan(30);
    expect(files.flatMap(([file, source]) => brokenRules(file, source))).toEqual([]);
  });
});
