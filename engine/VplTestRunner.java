import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.*;

/**
 * Shared CSE201 VPL Unit Test & Structural Reflection Runner.
 * Runs each test with timeout protection and stdout capture, then emits
 * both a human-readable VPL report and a structured JSON payload.
 */
public class VplTestRunner {

    @FunctionalInterface
    public interface ThrowingRunnable {
        void run() throws Throwable;
    }

    public static class TestResult {
        public final String group;
        public final String name;
        public final int maxPoints;
        public final int earnedPoints;
        public final boolean passed;
        public final String message;
        public final long durationMs;
        public final boolean unexpectedPrint;

        public TestResult(String group, String name, int maxPoints, int earnedPoints,
                          boolean passed, String message, long durationMs, boolean unexpectedPrint) {
            this.group = group;
            this.name = name;
            this.maxPoints = maxPoints;
            this.earnedPoints = earnedPoints;
            this.passed = passed;
            this.message = message;
            this.durationMs = durationMs;
            this.unexpectedPrint = unexpectedPrint;
        }
    }

    private final List<TestResult> results = new ArrayList<>();
    private final long timeoutMs;
    private final PrintStream realOut = System.out;
    private boolean anyUnexpectedPrint = false;

    public VplTestRunner() {
        this(2500);
    }

    public VplTestRunner(long timeoutMs) {
        this.timeoutMs = timeoutMs;
    }

    public void test(String group, String name, int points, ThrowingRunnable fn) {
        long start = System.nanoTime();
        ByteArrayOutputStream captured = new ByteArrayOutputStream();
        PrintStream captureStream = new PrintStream(captured);
        ExecutorService exec = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "vpl-test-worker");
            t.setDaemon(true);
            return t;
        });

        boolean passed = false;
        String message = "Passed";
        boolean printed = false;

        try {
            System.setOut(captureStream);
            Future<Throwable> future = exec.submit(() -> {
                try {
                    fn.run();
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Throwable err = future.get(timeoutMs, TimeUnit.MILLISECONDS);
            captureStream.flush();
            String stdoutText = captured.toString().trim();
            if (!stdoutText.isEmpty()) {
                printed = true;
                anyUnexpectedPrint = true;
            }

            if (err == null) {
                passed = true;
                if (printed) {
                    message = "Passed (Warning: method printed to stdout: \"" + truncate(stdoutText, 60) + "\")";
                }
            } else {
                message = formatThrowable(err);
            }
        } catch (TimeoutException te) {
            message = "Timed out after " + timeoutMs + " ms (possible infinite recursion or infinite loop)";
        } catch (Throwable t) {
            message = formatThrowable(t);
        } finally {
            System.setOut(realOut);
            exec.shutdownNow();
        }

        long durationMs = Math.max(1, (System.nanoTime() - start) / 1_000_000L);
        results.add(new TestResult(group, name, points, passed ? points : 0, passed, message, durationMs, printed));
    }

    public void checkNoPrinting(String group, int points) {
        boolean anyPassed = false;
        for (TestResult r : results) {
            if (r.passed) {
                anyPassed = true;
                break;
            }
        }
        boolean ok = anyPassed && !anyUnexpectedPrint;
        String msg = !anyPassed
            ? "Requires at least one functional test to pass."
            : (ok ? "Passed" : "One or more required methods printed to System.out. Remove print statements from required methods.");
        results.add(new TestResult(
            group,
            "No required method prints to System.out",
            points,
            ok ? points : 0,
            ok,
            msg,
            1,
            false
        ));
    }

    public void finish() {
        int earned = 0;
        int total = 0;
        int passCount = 0;

        realOut.println("============================================================");
        realOut.println("CSE201 VPL AUTOMATED EVALUATION REPORT");
        realOut.println("============================================================");

        String lastGroup = null;
        for (TestResult r : results) {
            if (!r.group.equals(lastGroup)) {
                realOut.println("\n[" + r.group + "]");
                lastGroup = r.group;
            }
            earned += r.earnedPoints;
            total += r.maxPoints;
            if (r.passed) passCount++;
            String status = r.passed ? "PASS" : "FAIL";
            realOut.printf("  [%s] (%d/%d pts, %dms) %s%n",
                status, r.earnedPoints, r.maxPoints, r.durationMs, r.name);
            if (!r.passed || r.unexpectedPrint) {
                realOut.println("         -> " + r.message);
            }
        }

        realOut.println("\n------------------------------------------------------------");
        realOut.printf("Tests Passed: %d / %d%n", passCount, results.size());
        realOut.printf("Score: %d / %d%n", earned, total);
        realOut.println("------------------------------------------------------------");

        // Emit structured JSON for web UI
        realOut.println("___VPL_JSON_START___");
        StringBuilder sb = new StringBuilder();
        sb.append("{");
        sb.append("\"earned\":").append(earned).append(",");
        sb.append("\"total\":").append(total).append(",");
        sb.append("\"passedCount\":").append(passCount).append(",");
        sb.append("\"testCount\":").append(results.size()).append(",");
        sb.append("\"anyUnexpectedPrint\":").append(anyUnexpectedPrint).append(",");
        sb.append("\"results\":[");
        for (int i = 0; i < results.size(); i++) {
            TestResult r = results.get(i);
            if (i > 0) sb.append(",");
            sb.append("{");
            sb.append("\"group\":").append(jsonStr(r.group)).append(",");
            sb.append("\"name\":").append(jsonStr(r.name)).append(",");
            sb.append("\"maxPoints\":").append(r.maxPoints).append(",");
            sb.append("\"earnedPoints\":").append(r.earnedPoints).append(",");
            sb.append("\"passed\":").append(r.passed).append(",");
            sb.append("\"message\":").append(jsonStr(r.message)).append(",");
            sb.append("\"durationMs\":").append(r.durationMs).append(",");
            sb.append("\"unexpectedPrint\":").append(r.unexpectedPrint);
            sb.append("}");
        }
        sb.append("]}");
        realOut.println(sb.toString());
        realOut.println("___VPL_JSON_END___");
    }

    // ==================== Assertion Helpers ====================

    public static void fail(String msg) {
        throw new AssertionError(msg);
    }

    public static void assertTrue(boolean cond, String msg) {
        if (!cond) throw new AssertionError(msg);
    }

    public static void assertFalse(boolean cond, String msg) {
        if (cond) throw new AssertionError(msg);
    }

    public static void assertNull(Object actual, String msg) {
        if (actual != null) {
            throw new AssertionError(msg + " - expected null, got <" + actual + ">");
        }
    }

    public static void assertNotNull(Object actual, String msg) {
        if (actual == null) {
            throw new AssertionError(msg + " - expected non-null value, got null");
        }
    }

    public static void assertEquals(Object expected, Object actual, String msg) {
        if (!Objects.equals(expected, actual)) {
            throw new AssertionError(msg + " - expected <" + expected + ">, got <" + actual + ">");
        }
    }

    public static void assertEquals(long expected, long actual, String msg) {
        if (expected != actual) {
            throw new AssertionError(msg + " - expected <" + expected + ">, got <" + actual + ">");
        }
    }

    public static void assertEquals(double expected, double actual, double eps, String msg) {
        if (Double.isNaN(actual) || Math.abs(expected - actual) > eps) {
            throw new AssertionError(msg + " - expected <" + expected + ">, got <" + actual + ">");
        }
    }

    public static void assertArrayEquals(int[] expected, int[] actual, String msg) {
        if (!Arrays.equals(expected, actual)) {
            throw new AssertionError(msg + " - expected " + Arrays.toString(expected) + ", got " + Arrays.toString(actual));
        }
    }

    public static void assertArrayEquals(Object[] expected, Object[] actual, String msg) {
        if (!Arrays.equals(expected, actual)) {
            throw new AssertionError(msg + " - expected " + Arrays.toString(expected) + ", got " + Arrays.toString(actual));
        }
    }

    // ==================== Reflection Helpers ====================

    public static Class<?> requireTopLevelClass(String className, boolean mustBePublic) {
        try {
            Class<?> cls = Class.forName(className);
            if (cls.isMemberClass() || cls.isLocalClass() || cls.isAnonymousClass()) {
                fail("Class " + className + " must be a separate top-level class, not declared inside another class.");
            }
            boolean isPub = Modifier.isPublic(cls.getModifiers());
            if (mustBePublic && !isPub) {
                fail("Class " + className + " must be declared public.");
            }
            if (!mustBePublic && isPub) {
                fail("Only the main Lab class may be public; " + className + " must be package-private.");
            }
            return cls;
        } catch (ClassNotFoundException e) {
            fail("Required top-level class `" + className + "` was not found. Make sure it is declared as a top-level class in the lab file.");
            return null;
        }
    }

    public static void requireImplements(Class<?> cls, Class<?> iface) {
        if (!iface.isAssignableFrom(cls)) {
            fail("Class " + cls.getSimpleName() + " must declare `implements " + iface.getSimpleName() + "`.");
        }
    }

    public static Field requireField(Class<?> cls, String name, Class<?> expectedType) {
        try {
            Field f = cls.getDeclaredField(name);
            if (expectedType != null && !f.getType().equals(expectedType)) {
                fail("Field `" + cls.getSimpleName() + "." + name + "` must have type `"
                    + expectedType.getSimpleName() + "`, found `" + f.getType().getSimpleName() + "`.");
            }
            f.setAccessible(true);
            return f;
        } catch (NoSuchFieldException e) {
            fail("Required field `" + name + "` is missing on class `" + cls.getSimpleName() + "`.");
            return null;
        }
    }

    public static Object getFieldValue(Object instance, String fieldName) throws Exception {
        try {
            Field f = instance.getClass().getDeclaredField(fieldName);
            f.setAccessible(true);
            return f.get(instance);
        } catch (NoSuchFieldException e) {
            fail("Required field `" + fieldName + "` was not found on class `" + instance.getClass().getSimpleName() + "`.");
            return null;
        }
    }

    public static Constructor<?> requireConstructor(Class<?> cls, Class<?>... paramTypes) {
        try {
            Constructor<?> c = cls.getDeclaredConstructor(paramTypes);
            c.setAccessible(true);
            return c;
        } catch (NoSuchMethodException e) {
            fail("Required constructor " + cls.getSimpleName() + "(" + formatParamTypes(paramTypes) + ") is missing.");
            return null;
        }
    }

    public static Method requireDeclaredMethod(Class<?> cls, String name, Class<?>... paramTypes) {
        try {
            Method m = cls.getDeclaredMethod(name, paramTypes);
            m.setAccessible(true);
            return m;
        } catch (NoSuchMethodException e) {
            fail("Required method `" + cls.getSimpleName() + "." + name + "(" + formatParamTypes(paramTypes) + ")` is missing.");
            return null;
        }
    }

    public static Object invokeStatic(Class<?> cls, String methodName, Class<?>[] paramTypes, Object... args) throws Throwable {
        Method m;
        try {
            m = cls.getDeclaredMethod(methodName, paramTypes);
            m.setAccessible(true);
        } catch (NoSuchMethodException e) {
            fail("Missing required static method: `" + cls.getSimpleName() + "." + methodName + "(" + formatParamTypes(paramTypes) + ")`.");
            return null;
        }
        if (!Modifier.isStatic(m.getModifiers()) || !Modifier.isPublic(m.getModifiers())) {
            fail("Method `" + cls.getSimpleName() + "." + methodName + "` must be declared `public static`.");
        }
        try {
            return m.invoke(null, args);
        } catch (java.lang.reflect.InvocationTargetException ite) {
            throw ite.getCause() != null ? ite.getCause() : ite;
        }
    }

    public static Object invokeMethod(Object target, String methodName, Class<?>[] paramTypes, Object... args) throws Throwable {
        Method m;
        try {
            m = target.getClass().getDeclaredMethod(methodName, paramTypes);
            m.setAccessible(true);
        } catch (NoSuchMethodException e) {
            fail("Missing required method: `" + target.getClass().getSimpleName() + "." + methodName + "(" + formatParamTypes(paramTypes) + ")`.");
            return null;
        }
        try {
            return m.invoke(target, args);
        } catch (java.lang.reflect.InvocationTargetException ite) {
            throw ite.getCause() != null ? ite.getCause() : ite;
        }
    }

    public static Object newInstance(String className, Class<?>[] paramTypes, Object... args) throws Throwable {
        Class<?> cls;
        try {
            cls = Class.forName(className);
        } catch (ClassNotFoundException e) {
            fail("Required top-level class `" + className + "` was not found.");
            return null;
        }
        Constructor<?> c = requireConstructor(cls, paramTypes);
        try {
            return c.newInstance(args);
        } catch (java.lang.reflect.InvocationTargetException ite) {
            throw ite.getCause() != null ? ite.getCause() : ite;
        }
    }

    private static String formatParamTypes(Class<?>... types) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < types.length; i++) {
            if (i > 0) sb.append(", ");
            sb.append(types[i].getSimpleName());
        }
        return sb.toString();
    }

    private static String formatThrowable(Throwable t) {
        if (t instanceof java.lang.reflect.InvocationTargetException && t.getCause() != null) {
            t = t.getCause();
        }
        if (t instanceof AssertionError) {
            return t.getMessage() != null ? t.getMessage() : "Assertion failed";
        }
        if (t instanceof StackOverflowError) {
            return "StackOverflowError (missing or incorrect base case in recursion)";
        }
        String name = t.getClass().getSimpleName();
        String msg = t.getMessage();
        return msg != null ? name + ": " + msg : name;
    }

    private static String truncate(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max) + "...";
    }

    private static String jsonStr(String s) {
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }
        sb.append("\"");
        return sb.toString();
    }
}
