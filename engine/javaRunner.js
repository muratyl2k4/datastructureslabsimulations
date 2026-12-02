const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { checkStaticRules } = require('./staticChecker');

const ENGINE_DIR = __dirname;
const RUNNER_JAVA = path.join(ENGINE_DIR, 'VplTestRunner.java');

// Concurrency queue to protect small cloud containers (512MB-1GB RAM) when many students evaluate at once
const MAX_CONCURRENT_JOBS = Number(process.env.MAX_CONCURRENT_JOBS || 3);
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

function execProcess(cmd, args, { cwd, stdin = '', timeoutMs = 10000, maxBytes = 65536 } = {}) {
  return new Promise(resolve => {
    const start = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let truncated = false;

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
      resolve({
        exitCode: -1,
        stdout,
        stderr: stderr + '\nProcess error: ' + err.message,
        timedOut,
        truncated,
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
        ['-J-Xmx192m', '-encoding', 'UTF-8', fileName],
        { cwd: tmpDir, timeoutMs: 12000 }
      );

      if (compile.exitCode !== 0) {
        return {
          compiled: false,
          compileOutput: (compile.stderr || compile.stdout || 'Compilation failed').trim(),
          stdout: '',
          stderr: '',
          exitCode: compile.exitCode,
          timedOut: compile.timedOut,
          durationMs: compile.durationMs
        };
      }

      const run = await execProcess(
        java,
        ['-Xmx128m', '-XX:ActiveProcessorCount=1', mainClass],
        { cwd: tmpDir, stdin, timeoutMs: 6000 }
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
 * Stateless VPL evaluation: Static Contract Check -> Compile -> Unit Tests -> JSON Report.
 */
function evaluateSubmission({ labDir, meta, rules, code }) {
  return enqueueJob(async () => {
    const { javac, java } = findJavaBinaries();
    const tmpDir = makeTempDir('vpl-eval-');
    const evaluatedAt = new Date().toISOString();

    try {
      const staticResult = checkStaticRules(code, rules);

      const studentPath = path.join(tmpDir, meta.fileName);
      fs.writeFileSync(studentPath, code, 'utf8');

      const studentCompile = await execProcess(
        javac,
        ['-J-Xmx192m', '-encoding', 'UTF-8', meta.fileName],
        { cwd: tmpDir, timeoutMs: 12000 }
      );

      if (studentCompile.exitCode !== 0) {
        return {
          evaluatedAt,
          compiled: false,
          compileOutput: (studentCompile.stderr || studentCompile.stdout || 'Compilation error').trim(),
          staticCheck: staticResult,
          grade: 0,
          maxGrade: 100,
          passedCount: 0,
          testCount: 0,
          results: [],
          consoleOutput: `COMPILATION ERROR (0 / 100)\n\n${(studentCompile.stderr || studentCompile.stdout).trim()}`
        };
      }

      const testFileName = `${meta.mainClass}Test.java`;
      const testSrcPath = path.join(labDir, 'tests', testFileName);
      if (!fs.existsSync(testSrcPath)) {
        throw new Error(`Test suite not found: ${testSrcPath}`);
      }

      fs.copyFileSync(RUNNER_JAVA, path.join(tmpDir, 'VplTestRunner.java'));
      fs.copyFileSync(testSrcPath, path.join(tmpDir, testFileName));

      const testCompile = await execProcess(
        javac,
        ['-J-Xmx192m', '-encoding', 'UTF-8', '-cp', '.', 'VplTestRunner.java', testFileName],
        { cwd: tmpDir, timeoutMs: 12000 }
      );

      if (testCompile.exitCode !== 0) {
        const diag = (testCompile.stderr || testCompile.stdout || 'Test compilation failed').trim();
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
          consoleOutput:
            `CONTRACT / SIGNATURE COMPILATION ERROR (0 / 100)\n` +
            `Your file compiled on its own, but did not match the exact interfaces expected by the Grading Contract:\n\n${diag}`
        };
      }

      const testRun = await execProcess(
        java,
        ['-Xmx160m', '-Dfile.encoding=UTF-8', '-cp', '.', `${meta.mainClass}Test`],
        { cwd: tmpDir, timeoutMs: 20000, maxBytes: 524288 }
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
        return {
          evaluatedAt,
          compiled: true,
          compileOutput: (studentCompile.stderr || '').trim(),
          staticCheck: staticResult,
          grade: 0,
          maxGrade: 100,
          passedCount: 0,
          testCount: 0,
          results: [],
          consoleOutput:
            (testRun.timedOut ? 'EVALUATION TIMED OUT (possible infinite loop/recursion).\n\n' : '') +
            rawOut + (testRun.stderr ? `\nSTDERR:\n${testRun.stderr}` : '')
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
          `\n\n[STATIC CONTRACT VIOLATION — GRADE SET TO 0 / 100]\n` +
          staticResult.violations.map(v => `  x ${v}`).join('\n');
      }

      return {
        evaluatedAt,
        compiled: true,
        compileOutput: (studentCompile.stderr || '').trim(),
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
  runStudentMain,
  evaluateSubmission,
  getQueueStats
};
