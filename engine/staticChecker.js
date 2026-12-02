/**
 * Static source-code contract checker for CSE201 Java VPL labs.
 * Accurately strips comments and string/char literals before applying rules.
 */

function stripCommentsAndStrings(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i];
    const next = i + 1 < n ? source[i + 1] : '';

    // Single-line comment
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && source[i] !== '\n') i++;
      continue;
    }

    // Multi-line comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i + 1 < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i++;
      }
      i += 2;
      continue;
    }

    // Text block """..."""
    if (ch === '"' && next === '"' && i + 2 < n && source[i + 2] === '"') {
      out += '""';
      i += 3;
      while (i + 2 < n && !(source[i] === '"' && source[i + 1] === '"' && source[i + 2] === '"')) {
        if (source[i] === '\\') i += 2;
        else {
          if (source[i] === '\n') out += '\n';
          i++;
        }
      }
      i += 3;
      continue;
    }

    // String literal
    if (ch === '"') {
      out += '""';
      i++;
      while (i < n && source[i] !== '"') {
        if (source[i] === '\\') i += 2;
        else i++;
      }
      i++;
      continue;
    }

    // Char literal
    if (ch === '\'') {
      out += "''";
      i++;
      while (i < n && source[i] !== '\'') {
        if (source[i] === '\\') i += 2;
        else i++;
      }
      i++;
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

function normalizeWs(text) {
  return stripCommentsAndStrings(text).replace(/\s+/g, ' ').trim();
}

function checkStaticRules(source, rules = {}) {
  const clean = stripCommentsAndStrings(source);
  const violations = [];
  const checks = [];

  // 1. Package declaration check
  if (rules.forbidPackage !== false) {
    const hasPackage = /(?:^|\n)\s*package\s+[a-zA-Z0-9_.]+\s*;/.test(clean);
    checks.push({
      id: 'no-package',
      name: 'No package declaration',
      passed: !hasPackage,
      message: hasPackage ? 'Found a package declaration; remove `package ...;`.' : 'OK'
    });
    if (hasPackage) {
      violations.push('Package declaration is not allowed.');
    }
  }

  // 2. java.util import & fully-qualified usage whitelist
  if (Array.isArray(rules.allowedJavaUtil)) {
    const allowedSet = new Set(rules.allowedJavaUtil);
    const badImports = [];

    // Check import statements
    const importRegex = /import\s+(?:static\s+)?java\.util\.([a-zA-Z0-9_.*]+)\s*;/g;
    let m;
    while ((m = importRegex.exec(clean)) !== null) {
      const target = m[1];
      if (target === '*' || target.endsWith('.*')) {
        badImports.push(`import java.util.${target} (wildcard not allowed)`);
      } else {
        const rootClass = target.split('.')[0];
        if (!allowedSet.has(rootClass)) {
          badImports.push(`java.util.${target}`);
        }
      }
    }

    // Check fully-qualified references like java.util.ArrayList
    const cleanNoImports = clean.replace(/import\s+[^;]+;/g, '');
    const fqnRegex = /\bjava\.util\.([a-zA-Z0-9_]+)/g;
    while ((m = fqnRegex.exec(cleanNoImports)) !== null) {
      const cls = m[1];
      if (!allowedSet.has(cls)) {
        badImports.push(`java.util.${cls}`);
      }
    }

    const allowedDesc = allowedSet.size === 0
      ? 'none allowed'
      : `only ${Array.from(allowedSet).join(', ')} allowed`;

    checks.push({
      id: 'java-util-whitelist',
      name: `java.util usage policy (${allowedDesc})`,
      passed: badImports.length === 0,
      message: badImports.length === 0
        ? 'OK'
        : `Forbidden java.util usage: ${Array.from(new Set(badImports)).join(', ')}`
    });
    if (badImports.length > 0) {
      violations.push(`Forbidden java.util usage: ${Array.from(new Set(badImports)).join(', ')}`);
    }
  }

  // 3. Forbidden loops check (e.g., Lab 4 Recursion)
  if (rules.forbidLoops) {
    const foundLoops = [];
    if (/\bfor\s*\(/.test(clean)) foundLoops.push('for');
    if (/\bwhile\s*\(/.test(clean)) foundLoops.push('while');
    if (/\bdo\s*\{/.test(clean) || /\bdo\s+[a-zA-Z_]/.test(clean)) foundLoops.push('do');

    checks.push({
      id: 'no-loops',
      name: 'No loops (for / while / do) anywhere in file',
      passed: foundLoops.length === 0,
      message: foundLoops.length === 0
        ? 'OK'
        : `Loop construct(s) detected: ${foundLoops.join(', ')}. Every method must be recursive.`
    });
    if (foundLoops.length > 0) {
      violations.push(`Forbidden loop statement(s) used: ${foundLoops.join(', ')}`);
    }
  }

  // 4. Forbidden streams check
  if (rules.forbidStreams) {
    const hasStream = /\.stream\s*\(/.test(clean)
      || /\b(?:IntStream|LongStream|DoubleStream|Stream)\s*\./.test(clean)
      || /import\s+java\.util\.stream\./.test(clean);

    checks.push({
      id: 'no-streams',
      name: 'No Java Streams API usage',
      passed: !hasStream,
      message: hasStream ? 'Java Streams usage detected; solve recursively instead.' : 'OK'
    });
    if (hasStream) {
      violations.push('Forbidden Java Streams usage detected.');
    }
  }

  // 5. Custom forbidden regex patterns (e.g., Arrays.sort, Collections.sort)
  if (Array.isArray(rules.forbidPatterns)) {
    for (const rule of rules.forbidPatterns) {
      const re = new RegExp(rule.pattern);
      const hit = re.test(clean);
      checks.push({
        id: `forbid-${rule.id || 'pattern'}`,
        name: rule.label || `Forbidden pattern: ${rule.pattern}`,
        passed: !hit,
        message: hit ? (rule.message || `Forbidden construct matched: ${rule.pattern}`) : 'OK'
      });
      if (hit) {
        violations.push(rule.message || `Forbidden construct: ${rule.label || rule.pattern}`);
      }
    }
  }

  // 6. Required intact snippets (provided interfaces / helpers)
  if (Array.isArray(rules.requiredSnippets)) {
    const normSource = normalizeWs(source);
    for (const snip of rules.requiredSnippets) {
      const normExpected = normalizeWs(snip.code);
      const present = normSource.includes(normExpected);
      checks.push({
        id: `intact-${snip.id || 'snippet'}`,
        name: snip.label || 'Provided code remains unmodified',
        passed: present,
        message: present ? 'OK' : `Modified or missing required provided code: ${snip.label}`
      });
      if (!present) {
        violations.push(`Provided code was modified or removed: ${snip.label}`);
      }
    }
  }

  return {
    passed: violations.length === 0,
    violations,
    checks
  };
}

module.exports = {
  stripCommentsAndStrings,
  checkStaticRules
};
