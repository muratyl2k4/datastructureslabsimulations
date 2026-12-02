const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const { checkStaticRules } = require('./staticChecker');

const ENGINE_DIR = __dirname;
const RUNNER_JAVA = path.join(ENGINE_DIR, 'VplTestRunner.java');
const PRECOMPILED_DIR = path.join(ENGINE_DIR, 'classes');

// Concurrency queue to protect 512MB/0.1-CPU containers when multiple students evaluate at once
const MAX_CONCURRENT_JOBS = Number(process.env.MAX_CONCURRENT_JOBS || 2);
let activeJobs = 0;
const jobQueue = [];

function enqueueJob(fn) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      activeJobs++;
      try {
        resolve(await fn());
      } catch (err) {
        reject(err);
      } finally {
        activeJobs--;
        if (jobQueue.length > 0) {
          const next = jobQueue.shift();
          next();
        }
      }
    };

    if (activeJobs < MAX_CONCURRENT_JOBS) {
      run();
    } else {
      jobQueue.push(run);
    }
  });
}

function getQueueStats() {
  return { activeJobs, queuedJobs: jobQueue.length, maxConcurrent: MAX_CONCURRENT_JOBS };
}

/**
 * Auto-detects JDK javac and java binaries across Linux/Docker and Windows.
 */
function findJavaBinaries() {
  const isWin = process.platform === 'win32';
  const ext = isWin ? '.exe' : '';

  if (process.env.JAVA_HOME) {
    const javac = path.join(process.env.JAVA_HOME, 'bin', `javac${ext}`);
    const java = path.join(process.env.JAVA_HOME, 'bin', `java${ext}`);
    if (fs.existsSync(javac) && fs.existsSync(java)) {
      return { javac, java };
    }
  }

  if (isWin) {
    const roots = ['C:\\Program Files\\Java', 'C:\\Program Files\\Eclipse Adoptium', 'C:\\Program Files\\Microsoft'];
    for (const root of roots) {
      if (!fs.existsSync(root)) continue;
      const dirs = fs.readdirSync(root).filter(d => /jdk/i.test(d)).sort().reverse();
      for (const dir of dirs) {
        const javac = path.join(root, dir, 'bin', 'javac.exe');
        const java = path.join(root, dir, 'bin', 'java.exe');
        if (fs.existsSync(javac) && fs.existsSync(java)) {
          return { javac, java };
        }
      }
    }
  }

  return { javac: `javac${ext}`, java: `java${ext}` };
}

let cachedJdkHealth = null;
function checkJdkHealth() {
  if (cachedJdkHealth) return cachedJdkHealth;
  const bins = findJavaBinaries();
  try {
    const res = spawnSync(bins.javac, ['-J-Xmx128m', '-J-XX:TieredStopAtLevel=1', '-version'], {
      encoding: 'utf8',
      timeout: 15000,
      windowsHide: true
    });
    if (res.error || res.status !== 0) {
      cachedJdkHealth = {
        available: false,
        version: null,
        error: res.error ? res.error.message : (res.stderr || res.stdout || `exit ${res.status}`).trim(),
        ...bins
      };
    } else {
      cachedJdkHealth = {
        available: true,
        version: (res.stdout || res.stderr || 'javac').trim(),
        error: null,
        ...bins
      };
    }
  } catch (err) {
    cachedJdkHealth = { available: false, version: null, error: err.message, ...bins };
  }
  return cachedJdkHealth;
}

function execProcess(cmd, args, { cwd, stdin = '', timeoutMs = 30000, maxBytes = 65536 } = {}) {
  return new Promise(resolve => {
    const start = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let truncated = false;
    let spawnError = null;

    const child = spawn(cmd, args, { cwd, windowsHide: true });

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch (_) {
        try { child.kill(); } catch (_) {}
      }
    }, timeoutMs);

    child.stdout.on('data', chunk => {
      if (stdout.length < maxBytes) {
        stdout += chunk.toString('utf8');
      } else {
        truncated = true;
      }
    });

    child.stderr.on('data', chunk => {
      if (stderr.length < maxBytes) {
        stderr += chunk.toString('utf8');
      } else {
        truncated = true;
      }
    });

    child.on('error', err => {
      clearTimeout(timer);
      spawnError = err.message;
      resolve({
        exitCode: -1,
        stdout,
        stderr: stderr + '\nProcess error: ' + err.message,
        timedOut,
        truncated,
        spawnError,
        durationMs: Date.now() - start
      });
    });

    child.on('close', code => {
      clearTimeout(timer);
      resolve({
        exitCode: code,
        stdout,
        stderr,
        timedOut,
        truncated,
        spawnError,
        durationMs: Date.now() - start
      });
    });

    if (stdin) {
      child.stdin.write(stdin.slice(0, 16384));
    }
    child.stdin.end();
  });
}

function makeTempDir(prefix = 'datalabs-vpl-') {
  const dir = path.join(os.tmpdir(), `${prefix}${crypto.randomBytes(6).toString('hex')}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function cleanupDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (_) {}
}

/**
 * Returns directory containing pre-compiled VplTestRunner.class.
 * Uses Docker build-time cache (/app/engine/classes) if present, otherwise compiles once into tmpdir.
 */
let runtimeRunnerDir = null;
async function ensureRunnerCompiled() {
  if (fs.existsSync(path.join(PRECOMPILED_DIR, 'VplTestRunner.class'))) {
    return PRECOMPILED_DIR;
  }
  if (runtimeRunnerDir && fs.existsSync(path.join(runtimeRunnerDir, 'VplTestRunner.class'))) {
    return runtimeRunnerDir;
  }
  const { javac } = findJavaBinaries();
  const dir = path.join(os.tmpdir(), 'datalabs-vpl-runner-cache');
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(RUNNER_JAVA, path.join(dir, 'VplTestRunner.java'));
  const res = await execProcess(
    javac,
    ['-J-Xmx192m', '-J-XX:TieredStopAtLevel=1', '-encoding', 'UTF-8', 'VplTestRunner.java'],
    { cwd: dir, timeoutMs: 45000 }
  );
  if (res.exitCode !== 0) {
    throw new Error(`VplTestRunner compile failed: ${res.stderr || res.stdout || (res.timedOut ? 'TIMEOUT' : 'unknown error')}`);
  }
  runtimeRunnerDir = dir;
  return dir;
}

function formatCompileFailure(res, stageLabel) {
  const raw = (res.stderr || res.stdout || '').trim();
  if (res.spawnError && /ENOENT/i.test(res.spawnError)) {
    return `${stageLabel}: Java compiler (javac) not found on this server!\n` +
      `If deploying on Render, make sure Runtime is set to "Docker" (not "Node") so OpenJDK is installed.\n\n` +
      `Details: ${res.spawnError}`;
  }
  if (res.timedOut) {
    return `${stageLabel}: Compilation timed out after ${res.durationMs} ms (server CPU may be busy; please try Evaluate again).` +
      (raw ? `\n\nPartial output:\n${raw}` : '');
  }
  return raw || `${stageLabel} failed (exit code ${res.exitCode}).`;
}

/**
 * Compiles and runs the student's main() method in an isolated temp folder.
 */
function runStudentMain({ fileName, mainClass, code, stdin = '' }) {
  return enqueueJob(async () => {
    const { javac, java } = findJavaBinaries();
    const tmpDir = makeTempDir('vpl-run-');

    try {
      const filePath = path.join(tmpDir, fileName);
      fs.writeFileSync(filePath, code, 'utf8');

      const compile = await execProcess(
        javac,
        ['-J-Xmx192m', '-J-XX:TieredStopAtLevel=1', '-encoding', 'UTF-8', fileName],
        { cwd: tmpDir, timeoutMs: 45000 }
      );

      if (compile.exitCode !== 0) {
        return {
          compiled: false,
          compileOutput: formatCompileFailure(compile, 'COMPILATION ERROR'),
          stdout: '',
          stderr: '',
          exitCode: compile.exitCode,
          timedOut: compile.timedOut,
          durationMs: compile.durationMs
        };
      }

      const run = await execProcess(
        java,
        ['-Xmx128m', '-XX:TieredStopAtLevel=1', '-Dfile.encoding=UTF-8', mainClass],
        { cwd: tmpDir, stdin, timeoutMs: 12000 }
      );

      return {
        compiled: true,
        compileOutput: (compile.stderr || '').trim(),
        stdout: run.stdout + (run.truncated ? '\n[Output truncated at 64 KB]' : ''),
        stderr: run.stderr,
        exitCode: run.exitCode,
        timedOut: run.timedOut,
        durationMs: run.durationMs
      };
    } finally {
      cleanupDir(tmpDir);
    }
  });
}

/**
 * Fast, stateless VPL evaluation (uses 1 single javac call + pre-compiled VplTestRunner):
 * Static Rules -> Single Compile (Student + Test) -> Run Unit Tests -> JSON Report.
 */
function evaluateSubmission({ labDir, meta, rules, code }) {
  return enqueueJob(async () => {
    const { javac, java } = findJavaBinaries();
    const tmpDir = makeTempDir('vpl-eval-');
    const evaluatedAt = new Date().toISOString();
    const cpSep = process.platform === 'win32' ? ';' : ':';

    try {
      const staticResult = checkStaticRules(code, rules);

      const testFileName = `${meta.mainClass}Test.java`;
      const testSrcPath = path.join(labDir, 'tests', testFileName);
      if (!fs.existsSync(testSrcPath)) {
        throw new Error(`Test suite not found: ${testSrcPath}`);
      }

      const runnerDir = await ensureRunnerCompiled();

      fs.writeFileSync(path.join(tmpDir, meta.fileName), code, 'utf8');
      fs.copyFileSync(testSrcPath, path.join(tmpDir, testFileName));

      // Single fast javac invocation (saves an entire JVM cold start on low-CPU containers!)
      const compile = await execProcess(
        javac,
        [
          '-J-Xmx192m',
          '-J-XX:TieredStopAtLevel=1',
          '-encoding', 'UTF-8',
          '-cp', `.${cpSep}${runnerDir}`,
          meta.fileName,
          testFileName
        ],
        { cwd: tmpDir, timeoutMs: 45000 }
      );

      if (compile.exitCode !== 0) {
        const diag = formatCompileFailure(compile, 'COMPILATION ERROR');
        return {
          evaluatedAt,
          compiled: false,
          compileOutput: diag,
          staticCheck: staticResult,
          grade: 0,
          maxGrade: 100,
          passedCount: 0,
          testCount: 0,
          results: [],
          consoleOutput: `COMPILATION ERROR (0 / 100)\n\n${diag}`
        };
      }

      const testRun = await execProcess(
        java,
        [
          '-Xmx160m',
          '-XX:TieredStopAtLevel=1',
          '-Dfile.encoding=UTF-8',
          '-cp', `.${cpSep}${runnerDir}`,
          `${meta.mainClass}Test`
        ],
        { cwd: tmpDir, timeoutMs: 45000, maxBytes: 524288 }
      );

      const rawOut = testRun.stdout || '';
      const startMarker = '___VPL_JSON_START___';
      const endMarker = '___VPL_JSON_END___';
      const sIdx = rawOut.indexOf(startMarker);
      const eIdx = rawOut.indexOf(endMarker);

      let parsed = null;
      let humanConsole = rawOut;

      if (sIdx !== -1 && eIdx !== -1) {
        const jsonStr = rawOut.slice(sIdx + startMarker.length, eIdx).trim();
        humanConsole = rawOut.slice(0, sIdx).trim();
        try {
          parsed = JSON.parse(jsonStr);
        } catch (_) {}
      }

      if (!parsed) {
        const reason = testRun.timedOut
          ? `EVALUATION TIMED OUT after ${testRun.durationMs} ms (possible infinite loop/recursion or slow server CPU).\n\n`
          : `EVALUATION RUNNER ERROR (exit code ${testRun.exitCode}).\n\n`;
        return {
          evaluatedAt,
          compiled: true,
          compileOutput: (compile.stderr || '').trim(),
          staticCheck: staticResult,
          grade: 0,
          maxGrade: 100,
          passedCount: 0,
          testCount: 0,
          results: [],
          consoleOutput: reason + rawOut + (testRun.stderr ? `\nSTDERR:\n${testRun.stderr}` : '')
        };
      }

      let finalGrade = parsed.total > 0 ? Math.round((parsed.earned / parsed.total) * 100) : 0;
      const staticChecksAsResults = staticResult.checks.map(c => ({
        group: 'Static Contract Rules',
        name: c.name,
        maxPoints: 0,
        earnedPoints: 0,
        passed: c.passed,
        message: c.message,
        durationMs: 1,
        unexpectedPrint: false,
        isStaticRule: true
      }));

      if (!staticResult.passed && rules.failGradeOnStaticViolation !== false) {
        finalGrade = 0;
        humanConsole +=
          `\n\n[STATIC CONTRACT VIOLATION - GRADE SET TO 0 / 100]\n` +
          staticResult.violations.map(v => `  x ${v}`).join('\n');
      }

      return {
        evaluatedAt,
        compiled: true,
        compileOutput: (compile.stderr || '').trim(),
        staticCheck: staticResult,
        grade: finalGrade,
        maxGrade: 100,
        rawEarned: parsed.earned,
        rawTotal: parsed.total,
        passedCount: parsed.passedCount,
        testCount: parsed.testCount,
        results: [...staticChecksAsResults, ...parsed.results],
        consoleOutput: humanConsole
      };
    } finally {
      cleanupDir(tmpDir);
    }
  });
}

module.exports = {
  findJavaBinaries,
  checkJdkHealth,
  runStudentMain,
  evaluateSubmission,
  getQueueStats
};
