import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Lab 11: AVL Trees — 100-Point Automated VPL Test Suite.
 * Uses reflection for student-defined classes/methods so partial implementations
 * still compile cleanly and report exact per-part credit when students Evaluate early.
 */
public class Lab11Test {

    @SuppressWarnings("unchecked")
    private static <E extends Comparable<E>> MySearchTree<E> newAVLTree() throws Throwable {
        Object obj = VplTestRunner.newInstance("AVLTree", new Class<?>[0]);
        if (!(obj instanceof MySearchTree)) {
            VplTestRunner.fail("AVLTree must declare `implements MySearchTree<E>`.");
        }
        return (MySearchTree<E>) obj;
    }

    private static MySearchTree<Integer> makeTree(int... vals) throws Throwable {
        MySearchTree<Integer> tree = newAVLTree();
        for (int v : vals) tree.insert(v);
        return tree;
    }

    /**
     * Recursively verifies EVERY AVL invariant on every node in the tree via reflection:
     * 1. Strict BST ordering (lower < node.element < upper)
     * 2. Stored node.height equals 1 + max(actualHeight(left), actualHeight(right))
     * 3. Balance factor |h(left) - h(right)| <= 1
     * 4. Total reachable node count equals tree.size() and tree.height() matches root height
     */
    @SuppressWarnings("unchecked")
    private static <E extends Comparable<E>> void verifyAVLInvariants(MySearchTree<E> tree, String context) throws Exception {
        Object root = VplTestRunner.getFieldValue(tree, "root");
        int[] count = {0};
        int actualHeight = checkNode(root, null, null, count, context);
        VplTestRunner.assertEquals(tree.size(), count[0], context + ": reachable node count must match size()");
        VplTestRunner.assertEquals(actualHeight, tree.height(), context + ": tree.height() must match actual height");
    }

    @SuppressWarnings("unchecked")
    private static <E extends Comparable<E>> int checkNode(
            Object n, E lower, E upper, int[] count, String ctx) throws Exception {
        if (n == null) return -1;
        E elem = (E) VplTestRunner.getFieldValue(n, "element");
        Object left = VplTestRunner.getFieldValue(n, "left");
        Object right = VplTestRunner.getFieldValue(n, "right");
        int storedH = (Integer) VplTestRunner.getFieldValue(n, "height");

        VplTestRunner.assertNotNull(elem, ctx + ": node.element must never be null");
        if (lower != null && elem.compareTo(lower) <= 0) {
            VplTestRunner.fail(ctx + ": BST violation at " + elem + " (must be > " + lower + ")");
        }
        if (upper != null && elem.compareTo(upper) >= 0) {
            VplTestRunner.fail(ctx + ": BST violation at " + elem + " (must be < " + upper + ")");
        }
        count[0]++;
        int lh = checkNode(left, lower, elem, count, ctx);
        int rh = checkNode(right, elem, upper, count, ctx);
        int expectedH = 1 + Math.max(lh, rh);
        if (storedH != expectedH) {
            VplTestRunner.fail(ctx + ": wrong stored height at node " + elem
                + " — expected " + expectedH + ", got " + storedH);
        }
        int bf = lh - rh;
        if (bf < -1 || bf > 1) {
            VplTestRunner.fail(ctx + ": AVL balance violation at node " + elem
                + " — balance factor is " + bf);
        }
        return expectedH;
    }

    public static void main(String[] args) {
        VplTestRunner t = new VplTestRunner(3000);

        // ==================== 1. Structure & Reflection (12 pts) ====================
        t.test("Structure & Contract", "Top-level classes, interfaces, fields, constructors, and required private methods", 12, () -> {
            Class<?> nodeCls = VplTestRunner.requireTopLevelClass("AVLNode", false);
            VplTestRunner.requireField(nodeCls, "element", Object.class);
            VplTestRunner.requireField(nodeCls, "left", nodeCls);
            VplTestRunner.requireField(nodeCls, "right", nodeCls);
            VplTestRunner.requireField(nodeCls, "height", int.class);
            VplTestRunner.requireConstructor(nodeCls, Object.class);

            Object sample = VplTestRunner.newInstance("AVLNode", new Class<?>[]{Object.class}, "hello");
            VplTestRunner.assertEquals("hello", VplTestRunner.getFieldValue(sample, "element"), "AVLNode constructor sets element");
            VplTestRunner.assertNull(VplTestRunner.getFieldValue(sample, "left"), "AVLNode constructor sets left=null");
            VplTestRunner.assertNull(VplTestRunner.getFieldValue(sample, "right"), "AVLNode constructor sets right=null");
            VplTestRunner.assertEquals(0, VplTestRunner.getFieldValue(sample, "height"), "AVLNode constructor sets height=0");

            Class<?> treeCls = VplTestRunner.requireTopLevelClass("AVLTree", false);
            VplTestRunner.requireImplements(treeCls, MySearchTree.class);
            VplTestRunner.requireImplements(treeCls, MyList.class);
            VplTestRunner.requireField(treeCls, "root", nodeCls);
            VplTestRunner.requireField(treeCls, "size", int.class);
            VplTestRunner.requireConstructor(treeCls);

            // Layer 1 required private methods
            VplTestRunner.requireDeclaredMethod(treeCls, "insertNode", nodeCls, Comparable.class);
            VplTestRunner.requireDeclaredMethod(treeCls, "deleteNode", nodeCls, Comparable.class);
            VplTestRunner.requireDeclaredMethod(treeCls, "findMin", nodeCls);
            VplTestRunner.requireDeclaredMethod(treeCls, "swap", nodeCls, nodeCls);

            // Layer 2 required private methods
            VplTestRunner.requireDeclaredMethod(treeCls, "getHeight", nodeCls);
            VplTestRunner.requireDeclaredMethod(treeCls, "updateHeight", nodeCls);
            VplTestRunner.requireDeclaredMethod(treeCls, "balanceFactor", nodeCls);
            VplTestRunner.requireDeclaredMethod(treeCls, "rotateLeft", nodeCls);
            VplTestRunner.requireDeclaredMethod(treeCls, "rotateRight", nodeCls);
            VplTestRunner.requireDeclaredMethod(treeCls, "balance", nodeCls);
        });

        // ==================== 2. Empty, Nulls, Duplicates & Generics (12 pts) ====================
        t.test("BST Basics & Edge Cases", "Empty tree, nulls, set duplicates, single node, reuse, and String compareTo", 12, () -> {
            MySearchTree<Integer> tree = newAVLTree();
            VplTestRunner.assertEquals(0, tree.size(), "empty size");
            VplTestRunner.assertTrue(tree.isEmpty(), "empty isEmpty");
            VplTestRunner.assertEquals(-1, tree.height(), "empty height is -1");
            VplTestRunner.assertNull(tree.min(), "empty min");
            VplTestRunner.assertNull(tree.max(), "empty max");
            VplTestRunner.assertEquals(Collections.emptyList(), tree.inorder(), "empty inorder");
            VplTestRunner.assertEquals(Collections.emptyList(), tree.preorder(), "empty preorder");
            VplTestRunner.assertEquals(Collections.emptyList(), tree.postorder(), "empty postorder");

            VplTestRunner.assertFalse(tree.insert(null), "insert(null) returns false");
            VplTestRunner.assertFalse(tree.remove(null), "remove(null) returns false");
            VplTestRunner.assertFalse(tree.contains(null), "contains(null) returns false");
            VplTestRunner.assertFalse(tree.remove(42), "remove absent on empty");

            VplTestRunner.assertTrue(tree.insert(42), "insert(42)");
            VplTestRunner.assertFalse(tree.insert(42), "duplicate insert returns false");
            VplTestRunner.assertEquals(1, tree.size(), "size stays 1");
            VplTestRunner.assertEquals(0, tree.height(), "single node height is 0");
            VplTestRunner.assertEquals(Integer.valueOf(42), tree.min(), "single min");
            VplTestRunner.assertEquals(Integer.valueOf(42), tree.max(), "single max");
            VplTestRunner.assertTrue(tree.contains(42), "contains(42)");
            verifyAVLInvariants(tree, "single element");

            VplTestRunner.assertTrue(tree.remove(42), "remove only element");
            VplTestRunner.assertTrue(tree.isEmpty(), "empty after removing only element");
            VplTestRunner.assertNull(VplTestRunner.getFieldValue(tree, "root"), "root is null after emptying");
            VplTestRunner.assertEquals(-1, tree.height(), "height -1 after emptying");

            // Reuse after emptying
            VplTestRunner.assertTrue(tree.insert(10), "reuse insert 10");
            VplTestRunner.assertTrue(tree.insert(5), "reuse insert 5");
            VplTestRunner.assertEquals(Arrays.asList(5, 10), tree.inorder(), "reuse inorder");
            verifyAVLInvariants(tree, "reused tree");

            // Generic String test (catches == instead of compareTo)
            MySearchTree<String> words = newAVLTree();
            words.insert("pear");
            words.insert("apple");
            words.insert("kiwi");
            VplTestRunner.assertTrue(words.contains(new String("kiwi")), "contains must use compareTo, not ==");
            VplTestRunner.assertFalse(words.insert(new String("apple")), "duplicate String rejected via compareTo");
            VplTestRunner.assertEquals(Arrays.asList("kiwi", "apple", "pear"), words.preorder(), "String LR rotation");
            VplTestRunner.assertEquals("apple", words.min(), "String min");
            VplTestRunner.assertEquals("pear", words.max(), "String max");
            verifyAVLInvariants(words, "String AVL");
        });

        // ==================== 3. All Four 3-Node Rotations (12 pts) ====================
        t.test("AVL Rotations", "All four imbalance cases on insert: LL, RR, LR, RL", 12, () -> {
            List<Integer> expectedPre = Arrays.asList(20, 10, 30);
            List<Integer> expectedIn = Arrays.asList(10, 20, 30);

            MySearchTree<Integer> ll = makeTree(30, 20, 10);
            VplTestRunner.assertEquals(expectedPre, ll.preorder(), "LL preorder");
            VplTestRunner.assertEquals(expectedIn, ll.inorder(), "LL inorder");
            verifyAVLInvariants(ll, "LL");

            MySearchTree<Integer> rr = makeTree(10, 20, 30);
            VplTestRunner.assertEquals(expectedPre, rr.preorder(), "RR preorder");
            VplTestRunner.assertEquals(expectedIn, rr.inorder(), "RR inorder");
            verifyAVLInvariants(rr, "RR");

            MySearchTree<Integer> lr = makeTree(30, 10, 20);
            VplTestRunner.assertEquals(expectedPre, lr.preorder(), "LR preorder");
            VplTestRunner.assertEquals(expectedIn, lr.inorder(), "LR inorder");
            verifyAVLInvariants(lr, "LR");

            MySearchTree<Integer> rl = makeTree(10, 30, 20);
            VplTestRunner.assertEquals(expectedPre, rl.preorder(), "RL preorder");
            VplTestRunner.assertEquals(expectedIn, rl.inorder(), "RL inorder");
            verifyAVLInvariants(rl, "RL");
        });

        // ==================== 4. Prelab Traces: 1..7 and Page 5-6 insert(54) (14 pts) ====================
        t.test("Prelab Worked Examples", "Sorted 1..7 (Prelab p. 7) & LR double rotation insert(54) (Prelab pp. 5-6)", 14, () -> {
            MySearchTree<Integer> seq = newAVLTree();
            seq.insert(1); seq.insert(2); seq.insert(3);
            VplTestRunner.assertEquals(Arrays.asList(2, 1, 3), seq.preorder(), "after 1..3");
            seq.insert(4); seq.insert(5);
            VplTestRunner.assertEquals(Arrays.asList(2, 1, 4, 3, 5), seq.preorder(), "after 1..5");
            seq.insert(6);
            VplTestRunner.assertEquals(Arrays.asList(4, 2, 1, 3, 5, 6), seq.preorder(), "after 1..6");
            seq.insert(7);
            VplTestRunner.assertEquals(Arrays.asList(4, 2, 1, 3, 6, 5, 7), seq.preorder(), "after 1..7 preorder");
            VplTestRunner.assertEquals(Arrays.asList(1, 2, 3, 4, 5, 6, 7), seq.inorder(), "after 1..7 inorder");
            VplTestRunner.assertEquals(Arrays.asList(1, 3, 2, 5, 7, 6, 4), seq.postorder(), "after 1..7 postorder");
            verifyAVLInvariants(seq, "1..7");

            // Prelab Page 5 tree + Page 6 insert(54)
            MySearchTree<Integer> p5 = makeTree(44, 17, 78, 32, 50, 88, 48, 62);
            VplTestRunner.assertEquals(Arrays.asList(44, 17, 32, 78, 50, 48, 62, 88), p5.preorder(), "Page 5 tree preorder");
            VplTestRunner.assertEquals(3, p5.height(), "Page 5 tree height");
            verifyAVLInvariants(p5, "Page 5 tree");

            VplTestRunner.assertTrue(p5.insert(54), "insert(54) returns true");
            VplTestRunner.assertEquals(Arrays.asList(44, 17, 32, 62, 50, 48, 54, 78, 88), p5.preorder(), "Page 6 after LR double rotation");
            VplTestRunner.assertEquals(3, p5.height(), "height remains 3 after LR rotation");
            verifyAVLInvariants(p5, "Page 6 after insert(54)");
        });

        // ==================== 5. Deletion: All 3 Cases & Inorder Successor (14 pts) ====================
        t.test("Deletion Cases", "Leaf, left-only child, right-only child, 2-node root, 2-child successor (leaf & with right child)", 14, () -> {
            // 2-node root deletions (left-only and right-only)
            MySearchTree<Integer> twoL = makeTree(20, 10);
            VplTestRunner.assertTrue(twoL.remove(20), "remove root with only left child");
            VplTestRunner.assertEquals(Collections.singletonList(10), twoL.preorder(), "10 becomes root");
            verifyAVLInvariants(twoL, "2-node left-only root delete");

            MySearchTree<Integer> twoR = makeTree(10, 20);
            VplTestRunner.assertTrue(twoR.remove(10), "remove root with only right child");
            VplTestRunner.assertEquals(Collections.singletonList(20), twoR.preorder(), "20 becomes root");
            verifyAVLInvariants(twoR, "2-node right-only root delete");

            // Node with only a left child (non-root)
            MySearchTree<Integer> leftOnly = makeTree(20, 10, 30, 5);
            VplTestRunner.assertTrue(leftOnly.remove(10), "remove node 10 with only left child 5");
            VplTestRunner.assertEquals(Arrays.asList(20, 5, 30), leftOnly.preorder(), "5 replaces 10");
            verifyAVLInvariants(leftOnly, "left-only non-root delete");

            // Full 2-child deletions on Page 6 tree
            MySearchTree<Integer> tree = makeTree(44, 17, 78, 32, 50, 88, 48, 62, 54);
            VplTestRunner.assertTrue(tree.remove(44), "remove(44) two-child root");
            VplTestRunner.assertEquals(8, tree.size(), "size must drop by exactly 1 on two-child deletion");
            VplTestRunner.assertFalse(tree.contains(44), "44 removed");
            VplTestRunner.assertEquals(Arrays.asList(48, 17, 32, 62, 50, 54, 78, 88), tree.preorder(), "48 replaces 44");
            verifyAVLInvariants(tree, "after remove(44)");

            // Successor (50) HAS a right child (54)
            VplTestRunner.assertTrue(tree.remove(48), "remove(48) where successor 50 has right child 54");
            VplTestRunner.assertEquals(7, tree.size(), "size drops to 7");
            VplTestRunner.assertEquals(Arrays.asList(50, 17, 32, 62, 54, 78, 88), tree.preorder(), "50 replaces 48, 54 replaces 50");
            verifyAVLInvariants(tree, "after remove(48)");

            // Right-only non-root deletion
            VplTestRunner.assertTrue(tree.remove(17), "remove(17) with only right child 32");
            VplTestRunner.assertEquals(6, tree.size(), "size drops to 6");
            verifyAVLInvariants(tree, "after remove(17)");

            // Absent deletion
            VplTestRunner.assertFalse(tree.remove(999), "remove absent returns false");
            VplTestRunner.assertEquals(6, tree.size(), "size unchanged on absent remove");
        });

        // ==================== 6. Cascading Deletion, Equal-Children & Double-Rotation Deletion (16 pts) ====================
        t.test("AVL Deletion Balancing", "Cascading deletion (Prelab p. 7 delete 12), equal-children b=0 (p. 6), & LR/RL on deletion", 16, () -> {
            // Prelab Page 7 cascading deletion (2 rotations: at 11 then at 8)
            MySearchTree<Integer> p7 = makeTree(8, 5, 11, 3, 7, 10, 12, 2, 4, 6, 9, 1);
            VplTestRunner.assertEquals(Arrays.asList(8, 5, 3, 2, 1, 4, 7, 6, 11, 10, 9, 12), p7.preorder(), "Page 7 before delete(12)");
            VplTestRunner.assertEquals(4, p7.height(), "Page 7 height before delete(12)");
            verifyAVLInvariants(p7, "Page 7 before delete(12)");

            VplTestRunner.assertTrue(p7.remove(12), "remove(12)");
            VplTestRunner.assertEquals(11, p7.size(), "size is 11");
            VplTestRunner.assertEquals(Arrays.asList(5, 3, 2, 1, 4, 8, 7, 6, 10, 9, 11), p7.preorder(), "Page 7 after TWO cascading rotations");
            VplTestRunner.assertEquals(3, p7.height(), "height drops from 4 to 3");
            verifyAVLInvariants(p7, "Page 7 after delete(12)");

            // Equal-children left-heavy (b(n)=+2, b(n.left)==0 -> single rotateRight)
            MySearchTree<Integer> eqL = makeTree(20, 10, 30, 5, 15);
            VplTestRunner.assertTrue(eqL.remove(30), "remove(30)");
            VplTestRunner.assertEquals(Arrays.asList(10, 5, 20, 15), eqL.preorder(), "b(left)==0 must use single rotateRight");
            verifyAVLInvariants(eqL, "equal-children left-heavy");

            // Equal-children right-heavy (b(n)=-2, b(n.right)==0 -> single rotateLeft)
            MySearchTree<Integer> eqR = makeTree(10, 5, 20, 15, 25);
            VplTestRunner.assertTrue(eqR.remove(5), "remove(5)");
            VplTestRunner.assertEquals(Arrays.asList(20, 10, 15, 25), eqR.preorder(), "b(right)==0 must use single rotateLeft");
            verifyAVLInvariants(eqR, "equal-children right-heavy");

            // LR double rotation triggered by deletion
            MySearchTree<Integer> delLR = makeTree(20, 10, 30, 15);
            VplTestRunner.assertTrue(delLR.remove(30), "remove(30) triggers LR");
            VplTestRunner.assertEquals(Arrays.asList(15, 10, 20), delLR.preorder(), "deletion LR double rotation");
            verifyAVLInvariants(delLR, "deletion LR");

            // RL double rotation triggered by deletion
            MySearchTree<Integer> delRL = makeTree(10, 5, 20, 15);
            VplTestRunner.assertTrue(delRL.remove(5), "remove(5) triggers RL");
            VplTestRunner.assertEquals(Arrays.asList(15, 10, 20), delRL.preorder(), "deletion RL double rotation");
            verifyAVLInvariants(delRL, "deletion RL");
        });

        // ==================== 7. Large Scale O(log n) Stress Test (7 pts) ====================
        t.test("Scale & Balance Guarantee", "500 sorted insertions + 250 deletions preserve O(log n) height and all invariants", 7, () -> {
            MySearchTree<Integer> big = newAVLTree();
            for (int i = 1; i <= 500; i++) {
                VplTestRunner.assertTrue(big.insert(i), "insert " + i);
            }
            VplTestRunner.assertEquals(500, big.size(), "size 500");
            VplTestRunner.assertTrue(big.height() <= 12, "height must stay O(log n) <= 12 for n=500, got " + big.height());
            VplTestRunner.assertEquals(Integer.valueOf(1), big.min(), "min 1");
            VplTestRunner.assertEquals(Integer.valueOf(500), big.max(), "max 500");
            verifyAVLInvariants(big, "500 sorted inserts");

            for (int i = 2; i <= 500; i += 2) {
                VplTestRunner.assertTrue(big.remove(i), "remove " + i);
            }
            VplTestRunner.assertEquals(250, big.size(), "size 250 after removing evens");
            VplTestRunner.assertTrue(big.height() <= 10, "height <= 10 for n=250, got " + big.height());
            List<Integer> in = big.inorder();
            VplTestRunner.assertEquals(250, in.size(), "inorder size 250");
            for (int idx = 0; idx < 250; idx++) {
                VplTestRunner.assertEquals(Integer.valueOf(2 * idx + 1), in.get(idx), "odd element at " + idx);
            }
            verifyAVLInvariants(big, "after 250 removals");
        });

        // ==================== 8. Part 4: Using Your Search Tree (10 pts) ====================
        t.test("Part 4: Using Your Search Tree", "uniqueSorted: deduplication, sorting, non-mutation, empty & null", 5, () -> {
            Class<?>[] sig = {int[].class, MySearchTree.class};
            int[] orig = {5, 1, 5, -2, 3, 1};
            int[] copy = Arrays.copyOf(orig, orig.length);

            int[] res1 = (int[]) VplTestRunner.invokeStatic(Lab11.class, "uniqueSorted", sig, orig, newAVLTree());
            VplTestRunner.assertArrayEquals(new int[]{-2, 1, 3, 5}, res1, "uniqueSorted");
            VplTestRunner.assertArrayEquals(copy, orig, "must not modify input array");

            int[] res2 = (int[]) VplTestRunner.invokeStatic(Lab11.class, "uniqueSorted", sig, new int[]{4, 4, 4}, newAVLTree());
            VplTestRunner.assertArrayEquals(new int[]{4}, res2, "all duplicates");

            int[] res3 = (int[]) VplTestRunner.invokeStatic(Lab11.class, "uniqueSorted", sig, new int[]{}, newAVLTree());
            VplTestRunner.assertArrayEquals(new int[]{}, res3, "empty array");

            Object res4 = VplTestRunner.invokeStatic(Lab11.class, "uniqueSorted", sig, null, newAVLTree());
            VplTestRunner.assertNull(res4, "null returns null");
        });

        t.test("Part 4: Using Your Search Tree", "inRange: inclusive bounds, reversed range, empty & null", 5, () -> {
            Class<?>[] sig = {MySearchTree.class, int.class, int.class};
            MySearchTree<Integer> tree = makeTree(44, 17, 88, 8, 32, 65, 97, 28, 54, 82);

            VplTestRunner.assertEquals(
                Arrays.asList(32, 44, 54, 65),
                VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, tree, 30, 70),
                "inRange(30, 70)"
            );
            VplTestRunner.assertEquals(
                Arrays.asList(17, 28, 32),
                VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, tree, 17, 32),
                "inclusive endpoints"
            );
            VplTestRunner.assertEquals(
                Collections.emptyList(),
                VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, tree, 50, 10),
                "lo > hi returns empty"
            );
            VplTestRunner.assertEquals(
                Collections.emptyList(),
                VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, newAVLTree(), 0, 100),
                "empty tree"
            );
            VplTestRunner.assertEquals(
                Collections.emptyList(),
                VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, null, 0, 100),
                "null tree"
            );
            VplTestRunner.assertEquals(10, tree.size(), "inRange must not modify tree");
        });

        // ==================== 9. Contract Hygiene (3 pts) ====================
        t.checkNoPrinting("Grading Contract", 3);

        t.finish();
    }
}
