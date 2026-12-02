import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Lab 11: AVL Trees - 34 Granular Per-Class & Per-Method Unit Tests (100 Points).
 * Cleanly separated into:
 *   - Layer 1 (BST + Static Applications): 50 points (passes even when balance(n) simply returns n)
 *   - Layer 2 (AVL Heights, Rotations & Rebalancing): 50 points
 */
public class Lab11Test {

    @SuppressWarnings("unchecked")
    private static <E extends Comparable<E>> MySearchTree<E> newAVLTree() throws Throwable {
        Object obj = VplTestRunner.newInstance("AVLTree", new Class<?>[0]);
        if (!(obj instanceof MySearchTree)) {
            VplTestRunner.fail("Class `AVLTree` must declare `implements MySearchTree<E>`.");
        }
        return (MySearchTree<E>) obj;
    }

    private static MySearchTree<Integer> makeTree(int... vals) throws Throwable {
        MySearchTree<Integer> tree = newAVLTree();
        for (int v : vals) tree.insert(v);
        return tree;
    }

    /**
     * Layer 1 invariant check: strict BST ordering and reachable node count == size().
     * Does NOT require stored heights or AVL rotations, matching Prelab p. 4 ("Replace balance(n) with n, and you have a BST").
     */
    @SuppressWarnings("unchecked")
    private static <E extends Comparable<E>> void verifyBSTInvariants(MySearchTree<E> tree, String context) throws Exception {
        Object root = VplTestRunner.getFieldValue(tree, "root");
        int[] count = {0};
        checkBSTNode(root, null, null, count, context);
        VplTestRunner.assertEquals(tree.size(), count[0], context + " -> reachable node count does not match size()");
    }

    @SuppressWarnings("unchecked")
    private static <E extends Comparable<E>> void checkBSTNode(
            Object n, E lower, E upper, int[] count, String ctx) throws Exception {
        if (n == null) return;
        E elem = (E) VplTestRunner.getFieldValue(n, "element");
        Object left = VplTestRunner.getFieldValue(n, "left");
        Object right = VplTestRunner.getFieldValue(n, "right");

        VplTestRunner.assertNotNull(elem, ctx + " -> node.element is null");
        if (lower != null && elem.compareTo(lower) <= 0) {
            VplTestRunner.fail(ctx + " -> BST property broken at node " + elem + " (expected > " + lower + ")");
        }
        if (upper != null && elem.compareTo(upper) >= 0) {
            VplTestRunner.fail(ctx + " -> BST property broken at node " + elem + " (expected < " + upper + ")");
        }
        count[0]++;
        checkBSTNode(left, lower, elem, count, ctx);
        checkBSTNode(right, elem, upper, count, ctx);
    }

    /**
     * Layer 2 invariant check: strict BST ordering, exact stored node.height, |balanceFactor| <= 1, and size()/height().
     */
    @SuppressWarnings("unchecked")
    private static <E extends Comparable<E>> void verifyAVLInvariants(MySearchTree<E> tree, String context) throws Exception {
        Object root = VplTestRunner.getFieldValue(tree, "root");
        int[] count = {0};
        int actualHeight = checkAVLNode(root, null, null, count, context);
        VplTestRunner.assertEquals(tree.size(), count[0], context + " -> reachable node count does not match size()");
        VplTestRunner.assertEquals(actualHeight, tree.height(), context + " -> height() does not match actual tree height");
    }

    @SuppressWarnings("unchecked")
    private static <E extends Comparable<E>> int checkAVLNode(
            Object n, E lower, E upper, int[] count, String ctx) throws Exception {
        if (n == null) return -1;
        E elem = (E) VplTestRunner.getFieldValue(n, "element");
        Object left = VplTestRunner.getFieldValue(n, "left");
        Object right = VplTestRunner.getFieldValue(n, "right");
        int storedH = (Integer) VplTestRunner.getFieldValue(n, "height");

        VplTestRunner.assertNotNull(elem, ctx + " -> node.element is null");
        if (lower != null && elem.compareTo(lower) <= 0) {
            VplTestRunner.fail(ctx + " -> BST property broken at node " + elem + " (expected > " + lower + ")");
        }
        if (upper != null && elem.compareTo(upper) >= 0) {
            VplTestRunner.fail(ctx + " -> BST property broken at node " + elem + " (expected < " + upper + ")");
        }
        count[0]++;
        int lh = checkAVLNode(left, lower, elem, count, ctx);
        int rh = checkAVLNode(right, elem, upper, count, ctx);
        int expectedH = 1 + Math.max(lh, rh);
        if (storedH != expectedH) {
            VplTestRunner.fail(ctx + " -> wrong stored height at node " + elem
                + " (expected height=" + expectedH + ", found height=" + storedH
                + "; check updateHeight in balance/rotations)");
        }
        int bf = lh - rh;
        if (bf < -1 || bf > 1) {
            VplTestRunner.fail(ctx + " -> AVL balance violated at node " + elem
                + " (leftHeight=" + lh + ", rightHeight=" + rh + ", balanceFactor=" + bf + ")");
        }
        return expectedH;
    }

    public static void main(String[] args) {
        VplTestRunner t = new VplTestRunner(10000);

        // ==================== Group 1: AVLNode (4 pts, Layer 1) ====================
        t.test("AVLNode<E>", "AVLNode(E element) fields (element, left, right, height) & constructor", 4, () -> {
            Class<?> nodeCls = VplTestRunner.requireTopLevelClass("AVLNode", false);
            VplTestRunner.requireField(nodeCls, "element", Object.class);
            VplTestRunner.requireField(nodeCls, "left", nodeCls);
            VplTestRunner.requireField(nodeCls, "right", nodeCls);
            VplTestRunner.requireField(nodeCls, "height", int.class);
            VplTestRunner.requireConstructor(nodeCls, Object.class);

            Object node = VplTestRunner.newInstance("AVLNode", new Class<?>[]{Object.class}, "leaf");
            VplTestRunner.assertEquals("leaf", VplTestRunner.getFieldValue(node, "element"), "AVLNode.element");
            VplTestRunner.assertNull(VplTestRunner.getFieldValue(node, "left"), "AVLNode.left must start null");
            VplTestRunner.assertNull(VplTestRunner.getFieldValue(node, "right"), "AVLNode.right must start null");
            VplTestRunner.assertEquals(0, VplTestRunner.getFieldValue(node, "height"), "AVLNode.height must start 0");
        });

        // ==================== Group 2: AVLTree Empty & Null Safety (9 pts, Layer 1) ====================
        t.test("AVLTree - Empty & Nulls", "Empty tree: size()==0, isEmpty()==true, height()==-1, min()/max()==null", 3, () -> {
            Class<?> treeCls = VplTestRunner.requireTopLevelClass("AVLTree", false);
            VplTestRunner.requireImplements(treeCls, MySearchTree.class);
            VplTestRunner.requireField(treeCls, "root", Class.forName("AVLNode"));
            VplTestRunner.requireField(treeCls, "size", int.class);

            MySearchTree<Integer> tree = newAVLTree();
            VplTestRunner.assertEquals(0, tree.size(), "empty tree size()");
            VplTestRunner.assertTrue(tree.isEmpty(), "empty tree isEmpty()");
            VplTestRunner.assertEquals(-1, tree.height(), "empty tree height() must be -1");
            VplTestRunner.assertNull(tree.min(), "empty tree min() must be null");
            VplTestRunner.assertNull(tree.max(), "empty tree max() must be null");
        });

        t.test("AVLTree - Empty & Nulls", "Empty tree: inorder(), preorder(), postorder() return empty lists", 2, () -> {
            MySearchTree<Integer> tree = newAVLTree();
            VplTestRunner.assertEquals(Collections.emptyList(), tree.inorder(), "empty inorder()");
            VplTestRunner.assertEquals(Collections.emptyList(), tree.preorder(), "empty preorder()");
            VplTestRunner.assertEquals(Collections.emptyList(), tree.postorder(), "empty postorder()");
        });

        t.test("AVLTree - Empty & Nulls", "insert(null) returns false and leaves tree unchanged", 2, () -> {
            MySearchTree<Integer> tree = newAVLTree();
            VplTestRunner.assertFalse(tree.insert(null), "insert(null) on empty tree must return false");
            VplTestRunner.assertEquals(0, tree.size(), "size stays 0");
            tree.insert(10);
            VplTestRunner.assertFalse(tree.insert(null), "insert(null) on non-empty tree must return false");
            VplTestRunner.assertEquals(1, tree.size(), "size stays 1");
        });

        t.test("AVLTree - Empty & Nulls", "remove(null) and contains(null) return false without throwing", 2, () -> {
            MySearchTree<Integer> tree = makeTree(10, 5, 15);
            VplTestRunner.assertFalse(tree.contains(null), "contains(null) must return false");
            VplTestRunner.assertFalse(tree.remove(null), "remove(null) must return false");
            VplTestRunner.assertEquals(3, tree.size(), "size unchanged after remove(null)");
        });

        // ==================== Group 3: AVLTree Basic Operations (10 pts, Layer 1) ====================
        t.test("AVLTree - insert / contains / min / max", "Single insert updates size, height=0, min, max, contains", 3, () -> {
            MySearchTree<Integer> tree = newAVLTree();
            VplTestRunner.assertTrue(tree.insert(42), "insert(42) must return true");
            VplTestRunner.assertEquals(1, tree.size(), "size() after 1 insert");
            VplTestRunner.assertFalse(tree.isEmpty(), "isEmpty() after 1 insert");
            VplTestRunner.assertEquals(0, tree.height(), "height() of single node must be 0");
            VplTestRunner.assertEquals(Integer.valueOf(42), tree.min(), "min() of single node");
            VplTestRunner.assertEquals(Integer.valueOf(42), tree.max(), "max() of single node");
            VplTestRunner.assertTrue(tree.contains(42), "contains(42)");
            verifyBSTInvariants(tree, "single element");
        });

        t.test("AVLTree - insert / contains / min / max", "insert() rejects duplicates (set semantics)", 3, () -> {
            MySearchTree<Integer> tree = makeTree(20, 10, 30);
            VplTestRunner.assertFalse(tree.insert(20), "duplicate insert(20) must return false");
            VplTestRunner.assertFalse(tree.insert(10), "duplicate insert(10) must return false");
            VplTestRunner.assertEquals(3, tree.size(), "size must not increase on duplicate insert");
            VplTestRunner.assertEquals(Arrays.asList(20, 10, 30), tree.preorder(), "shape unchanged on duplicate");
            verifyBSTInvariants(tree, "duplicate insert");
        });

        t.test("AVLTree - insert / contains / min / max", "contains(), min(), max() on multi-node tree", 2, () -> {
            MySearchTree<Integer> tree = makeTree(44, 17, 88, 8, 32, 65, 97, 28, 54, 82);
            VplTestRunner.assertTrue(tree.contains(65), "contains(65)");
            VplTestRunner.assertTrue(tree.contains(8), "contains(8)");
            VplTestRunner.assertFalse(tree.contains(30), "contains(30) absent");
            VplTestRunner.assertFalse(tree.contains(100), "contains(100) absent");
            VplTestRunner.assertEquals(Integer.valueOf(8), tree.min(), "min() must be 8");
            VplTestRunner.assertEquals(Integer.valueOf(97), tree.max(), "max() must be 97");
            verifyBSTInvariants(tree, "multi-node BST");
        });

        t.test("AVLTree - insert / contains / min / max", "Generic AVLTree<String> compares via compareTo (not ==)", 2, () -> {
            MySearchTree<String> words = newAVLTree();
            words.insert("kiwi");
            words.insert("apple");
            words.insert("pear");
            VplTestRunner.assertTrue(words.contains(new String("kiwi")), "contains(new String(\"kiwi\")) must use compareTo");
            VplTestRunner.assertFalse(words.insert(new String("apple")), "duplicate String rejected via compareTo");
            VplTestRunner.assertEquals("apple", words.min(), "String min()");
            VplTestRunner.assertEquals("pear", words.max(), "String max()");
            VplTestRunner.assertEquals(Arrays.asList("apple", "kiwi", "pear"), words.inorder(), "String inorder");
            verifyBSTInvariants(words, "AVLTree<String>");
        });

        // ==================== Group 4: Insert Rotations (16 pts, Layer 2) ====================
        t.test("AVLTree - Insert Rotations", "Left-Left (30, 20, 10) -> single right rotation", 4, () -> {
            MySearchTree<Integer> tree = makeTree(30, 20, 10);
            VplTestRunner.assertEquals(Arrays.asList(20, 10, 30), tree.preorder(), "LL preorder after insert 30, 20, 10");
            VplTestRunner.assertEquals(Arrays.asList(10, 20, 30), tree.inorder(), "LL inorder");
            verifyAVLInvariants(tree, "LL rotation (30, 20, 10)");
        });

        t.test("AVLTree - Insert Rotations", "Right-Right (10, 20, 30) -> single left rotation", 4, () -> {
            MySearchTree<Integer> tree = makeTree(10, 20, 30);
            VplTestRunner.assertEquals(Arrays.asList(20, 10, 30), tree.preorder(), "RR preorder after insert 10, 20, 30");
            VplTestRunner.assertEquals(Arrays.asList(10, 20, 30), tree.inorder(), "RR inorder");
            verifyAVLInvariants(tree, "RR rotation (10, 20, 30)");
        });

        t.test("AVLTree - Insert Rotations", "Left-Right (30, 10, 20) -> left at 10, then right at 30", 4, () -> {
            MySearchTree<Integer> tree = makeTree(30, 10, 20);
            VplTestRunner.assertEquals(Arrays.asList(20, 10, 30), tree.preorder(), "LR preorder after insert 30, 10, 20");
            VplTestRunner.assertEquals(Arrays.asList(10, 20, 30), tree.inorder(), "LR inorder");
            verifyAVLInvariants(tree, "LR rotation (30, 10, 20)");
        });

        t.test("AVLTree - Insert Rotations", "Right-Left (10, 30, 20) -> right at 30, then left at 10", 4, () -> {
            MySearchTree<Integer> tree = makeTree(10, 30, 20);
            VplTestRunner.assertEquals(Arrays.asList(20, 10, 30), tree.preorder(), "RL preorder after insert 10, 30, 20");
            VplTestRunner.assertEquals(Arrays.asList(10, 20, 30), tree.inorder(), "RL inorder");
            verifyAVLInvariants(tree, "RL rotation (10, 30, 20)");
        });

        // ==================== Group 5: Prelab Insertion Traces & Traversals (12 pts, Layer 2) ====================
        t.test("AVLTree - Prelab Traces & Traversals", "Sorted insert 1..7 (Prelab p. 7) exact intermediate & final preorder", 4, () -> {
            MySearchTree<Integer> seq = newAVLTree();
            seq.insert(1); seq.insert(2); seq.insert(3);
            VplTestRunner.assertEquals(Arrays.asList(2, 1, 3), seq.preorder(), "preorder after 1..3");
            seq.insert(4); seq.insert(5);
            VplTestRunner.assertEquals(Arrays.asList(2, 1, 4, 3, 5), seq.preorder(), "preorder after 1..5");
            seq.insert(6);
            VplTestRunner.assertEquals(Arrays.asList(4, 2, 1, 3, 5, 6), seq.preorder(), "preorder after 1..6");
            seq.insert(7);
            VplTestRunner.assertEquals(Arrays.asList(4, 2, 1, 3, 6, 5, 7), seq.preorder(), "preorder after 1..7");
            VplTestRunner.assertEquals(2, seq.height(), "height after 1..7 must be 2");
            verifyAVLInvariants(seq, "sorted 1..7");
        });

        t.test("AVLTree - Prelab Traces & Traversals", "inorder() and postorder() on balanced 1..7 tree", 2, () -> {
            MySearchTree<Integer> seq = makeTree(1, 2, 3, 4, 5, 6, 7);
            VplTestRunner.assertEquals(Arrays.asList(1, 2, 3, 4, 5, 6, 7), seq.inorder(), "inorder() of 1..7");
            VplTestRunner.assertEquals(Arrays.asList(1, 3, 2, 5, 7, 6, 4), seq.postorder(), "postorder() of balanced 1..7");
        });

        t.test("AVLTree - Prelab Traces & Traversals", "Prelab pp. 5-6 insert(54) Left-Right double rotation at 78", 6, () -> {
            MySearchTree<Integer> p5 = makeTree(44, 17, 78, 32, 50, 88, 48, 62);
            VplTestRunner.assertEquals(Arrays.asList(44, 17, 32, 78, 50, 48, 62, 88), p5.preorder(), "Page 5 tree before insert(54)");
            verifyAVLInvariants(p5, "Page 5 tree");

            VplTestRunner.assertTrue(p5.insert(54), "insert(54) must return true");
            VplTestRunner.assertEquals(Arrays.asList(44, 17, 32, 62, 50, 48, 54, 78, 88), p5.preorder(), "Page 6 preorder after insert(54) (62 must rise)");
            VplTestRunner.assertEquals(3, p5.height(), "height remains 3 after LR double rotation");
            verifyAVLInvariants(p5, "Page 6 after insert(54)");
        });

        // ==================== Group 6: BST Deletion Cases (19 pts, Layer 1) ====================
        t.test("AVLTree.remove - Deletion Cases", "remove() on empty tree or absent element returns false", 2, () -> {
            MySearchTree<Integer> empty = newAVLTree();
            VplTestRunner.assertFalse(empty.remove(10), "remove(10) on empty tree");
            MySearchTree<Integer> tree = makeTree(20, 10, 30);
            VplTestRunner.assertFalse(tree.remove(99), "remove(99) absent");
            VplTestRunner.assertEquals(3, tree.size(), "size unchanged");
        });

        t.test("AVLTree.remove - Deletion Cases", "remove() only element empties tree & allows reuse", 3, () -> {
            MySearchTree<Integer> tree = makeTree(42);
            VplTestRunner.assertTrue(tree.remove(42), "remove(42)");
            VplTestRunner.assertTrue(tree.isEmpty(), "tree isEmpty() after removing only node");
            VplTestRunner.assertEquals(-1, tree.height(), "height() is -1 after emptying");
            VplTestRunner.assertNull(VplTestRunner.getFieldValue(tree, "root"), "root must be null");
            VplTestRunner.assertTrue(tree.insert(10), "reuse insert(10)");
            VplTestRunner.assertTrue(tree.insert(5), "reuse insert(5)");
            VplTestRunner.assertEquals(Arrays.asList(5, 10), tree.inorder(), "reused tree inorder");
            verifyBSTInvariants(tree, "reuse after emptying");
        });

        t.test("AVLTree.remove - Deletion Cases", "remove() leaf node (no rotation needed)", 2, () -> {
            MySearchTree<Integer> tree = makeTree(20, 10, 30, 5);
            VplTestRunner.assertTrue(tree.remove(5), "remove leaf 5");
            VplTestRunner.assertEquals(3, tree.size(), "size is 3");
            VplTestRunner.assertEquals(Arrays.asList(20, 10, 30), tree.preorder(), "preorder after leaf removal");
            verifyBSTInvariants(tree, "leaf removal");
        });

        t.test("AVLTree.remove - Deletion Cases", "remove() node with only a left child (root & non-root)", 3, () -> {
            MySearchTree<Integer> two = makeTree(20, 10);
            VplTestRunner.assertTrue(two.remove(20), "remove root 20 with only left child 10");
            VplTestRunner.assertEquals(Collections.singletonList(10), two.preorder(), "10 becomes root");
            verifyBSTInvariants(two, "root left-only delete");

            MySearchTree<Integer> tree = makeTree(20, 10, 30, 5);
            VplTestRunner.assertTrue(tree.remove(10), "remove non-root 10 with only left child 5");
            VplTestRunner.assertEquals(Arrays.asList(20, 5, 30), tree.preorder(), "5 replaces 10");
            verifyBSTInvariants(tree, "non-root left-only delete");
        });

        t.test("AVLTree.remove - Deletion Cases", "remove() node with only a right child (root & non-root)", 3, () -> {
            MySearchTree<Integer> two = makeTree(10, 20);
            VplTestRunner.assertTrue(two.remove(10), "remove root 10 with only right child 20");
            VplTestRunner.assertEquals(Collections.singletonList(20), two.preorder(), "20 becomes root");
            verifyBSTInvariants(two, "root right-only delete");

            MySearchTree<Integer> tree = makeTree(20, 10, 30, 15);
            VplTestRunner.assertTrue(tree.remove(10), "remove non-root 10 with only right child 15");
            VplTestRunner.assertEquals(Arrays.asList(20, 15, 30), tree.preorder(), "15 replaces 10");
            verifyBSTInvariants(tree, "non-root right-only delete");
        });

        t.test("AVLTree.remove - Deletion Cases", "remove() 2-child root using inorder successor (leaf successor)", 3, () -> {
            // Exact Prelab Page 5 tree (already balanced, requires 0 rotations on insert)
            MySearchTree<Integer> tree = makeTree(44, 17, 78, 32, 50, 88, 48, 62);
            VplTestRunner.assertTrue(tree.remove(44), "remove(44)");
            VplTestRunner.assertEquals(7, tree.size(), "size must drop by 1 (not 2) on two-child deletion");
            VplTestRunner.assertFalse(tree.contains(44), "44 must be absent");
            VplTestRunner.assertEquals(Arrays.asList(48, 17, 32, 78, 50, 62, 88), tree.preorder(), "inorder successor 48 must replace 44");
            verifyBSTInvariants(tree, "2-child root delete (leaf successor)");
        });

        t.test("AVLTree.remove - Deletion Cases", "remove() 2-child node whose inorder successor has a right child", 3, () -> {
            // Already balanced tree (0 insert rotations); successor of 44 is 50, whose right child is 54
            MySearchTree<Integer> tree = makeTree(44, 17, 62, 32, 50, 78, 54, 88);
            VplTestRunner.assertTrue(tree.remove(44), "remove(44)");
            VplTestRunner.assertEquals(7, tree.size(), "size drops to 7");
            VplTestRunner.assertEquals(Arrays.asList(50, 17, 32, 62, 54, 78, 88), tree.preorder(), "successor 50 replaces 44 and 54 replaces 50");
            verifyBSTInvariants(tree, "2-child delete (successor with right child)");
        });

        // ==================== Group 7: AVL Deletion Rebalancing (16 pts, Layer 2) ====================
        t.test("AVLTree.remove - Rebalancing", "Equal-children left-heavy (b(left)==0, Prelab p. 6) -> single rotateRight", 3, () -> {
            MySearchTree<Integer> tree = makeTree(20, 10, 30, 5, 15);
            VplTestRunner.assertTrue(tree.remove(30), "remove(30)");
            VplTestRunner.assertEquals(Arrays.asList(10, 5, 20, 15), tree.preorder(), "when b(n)=+2 and b(n.left)==0, must use single rotateRight");
            verifyAVLInvariants(tree, "equal-children left-heavy deletion");
        });

        t.test("AVLTree.remove - Rebalancing", "Equal-children right-heavy (b(right)==0, Prelab p. 6) -> single rotateLeft", 3, () -> {
            MySearchTree<Integer> tree = makeTree(10, 5, 20, 15, 25);
            VplTestRunner.assertTrue(tree.remove(5), "remove(5)");
            VplTestRunner.assertEquals(Arrays.asList(20, 10, 15, 25), tree.preorder(), "when b(n)=-2 and b(n.right)==0, must use single rotateLeft");
            verifyAVLInvariants(tree, "equal-children right-heavy deletion");
        });

        t.test("AVLTree.remove - Rebalancing", "Left-Right double rotation triggered by deletion", 2, () -> {
            MySearchTree<Integer> tree = makeTree(20, 10, 30, 15);
            VplTestRunner.assertTrue(tree.remove(30), "remove(30)");
            VplTestRunner.assertEquals(Arrays.asList(15, 10, 20), tree.preorder(), "deletion LR double rotation");
            verifyAVLInvariants(tree, "deletion LR");
        });

        t.test("AVLTree.remove - Rebalancing", "Right-Left double rotation triggered by deletion", 2, () -> {
            MySearchTree<Integer> tree = makeTree(10, 5, 20, 15);
            VplTestRunner.assertTrue(tree.remove(5), "remove(5)");
            VplTestRunner.assertEquals(Arrays.asList(15, 10, 20), tree.preorder(), "deletion RL double rotation");
            verifyAVLInvariants(tree, "deletion RL");
        });

        t.test("AVLTree.remove - Rebalancing", "Cascading deletion remove(12) (Prelab p. 7): 2 rotations, height 4 -> 3", 6, () -> {
            MySearchTree<Integer> p7 = makeTree(8, 5, 11, 3, 7, 10, 12, 2, 4, 6, 9, 1);
            VplTestRunner.assertEquals(Arrays.asList(8, 5, 3, 2, 1, 4, 7, 6, 11, 10, 9, 12), p7.preorder(), "Page 7 before remove(12)");
            VplTestRunner.assertEquals(4, p7.height(), "height before remove(12) is 4");

            VplTestRunner.assertTrue(p7.remove(12), "remove(12)");
            VplTestRunner.assertEquals(11, p7.size(), "size is 11");
            VplTestRunner.assertEquals(Arrays.asList(5, 3, 2, 1, 4, 8, 7, 6, 10, 9, 11), p7.preorder(), "Page 7 preorder after cascading rotations (at 11 then at 8)");
            VplTestRunner.assertEquals(3, p7.height(), "height must drop from 4 to 3");
            verifyAVLInvariants(p7, "Page 7 cascading delete(12)");
        });

        // ==================== Group 8: Scale & O(log n) Stress Test (6 pts, Layer 2) ====================
        t.test("AVLTree - O(log n) Stress Test", "500 sorted insertions preserve height <= 12 & all node invariants", 3, () -> {
            MySearchTree<Integer> big = newAVLTree();
            for (int i = 1; i <= 500; i++) {
                VplTestRunner.assertTrue(big.insert(i), "insert(" + i + ")");
            }
            VplTestRunner.assertEquals(500, big.size(), "size 500");
            VplTestRunner.assertTrue(big.height() <= 12, "height must stay O(log n) <= 12 for n=500, got " + big.height());
            VplTestRunner.assertEquals(Integer.valueOf(1), big.min(), "min 1");
            VplTestRunner.assertEquals(Integer.valueOf(500), big.max(), "max 500");
            verifyAVLInvariants(big, "500 sorted inserts");
        });

        t.test("AVLTree - O(log n) Stress Test", "Removing 250 even numbers preserves sorted odd inorder & all invariants", 3, () -> {
            MySearchTree<Integer> big = newAVLTree();
            for (int i = 1; i <= 500; i++) big.insert(i);
            for (int i = 2; i <= 500; i += 2) {
                VplTestRunner.assertTrue(big.remove(i), "remove(" + i + ")");
            }
            VplTestRunner.assertEquals(250, big.size(), "size 250");
            VplTestRunner.assertTrue(big.height() <= 10, "height <= 10 for n=250, got " + big.height());
            List<Integer> in = big.inorder();
            VplTestRunner.assertEquals(250, in.size(), "inorder size 250");
            for (int idx = 0; idx < 250; idx++) {
                VplTestRunner.assertEquals(Integer.valueOf(2 * idx + 1), in.get(idx), "odd element at index " + idx);
            }
            verifyAVLInvariants(big, "after 250 removals");
        });

        // ==================== Group 9: Lab11.uniqueSorted (4 pts, Layer 1) ====================
        t.test("Lab11.uniqueSorted", "Deduplicates, sorts ascending, and does not modify input array", 2, () -> {
            Class<?>[] sig = {int[].class, MySearchTree.class};
            int[] orig = {5, 1, 5, -2, 3, 1};
            int[] copy = Arrays.copyOf(orig, orig.length);

            int[] res = (int[]) VplTestRunner.invokeStatic(Lab11.class, "uniqueSorted", sig, orig, newAVLTree());
            VplTestRunner.assertArrayEquals(new int[]{-2, 1, 3, 5}, res, "uniqueSorted([5, 1, 5, -2, 3, 1])");
            VplTestRunner.assertArrayEquals(copy, orig, "uniqueSorted must not modify input array");
        });

        t.test("Lab11.uniqueSorted", "Handles null, empty array, and all-duplicate array", 2, () -> {
            Class<?>[] sig = {int[].class, MySearchTree.class};
            VplTestRunner.assertNull(VplTestRunner.invokeStatic(Lab11.class, "uniqueSorted", sig, null, newAVLTree()), "uniqueSorted(null)");
            VplTestRunner.assertArrayEquals(new int[]{}, (int[]) VplTestRunner.invokeStatic(Lab11.class, "uniqueSorted", sig, new int[]{}, newAVLTree()), "uniqueSorted([])");
            VplTestRunner.assertArrayEquals(new int[]{4}, (int[]) VplTestRunner.invokeStatic(Lab11.class, "uniqueSorted", sig, new int[]{4, 4, 4}, newAVLTree()), "uniqueSorted([4, 4, 4])");
        });

        // ==================== Group 10: Lab11.inRange (4 pts, Layer 1) ====================
        t.test("Lab11.inRange", "Returns inclusive [lo, hi] elements in ascending order without modifying tree", 2, () -> {
            Class<?>[] sig = {MySearchTree.class, int.class, int.class};
            MySearchTree<Integer> tree = makeTree(44, 17, 88, 8, 32, 65, 97, 28, 54, 82);
            VplTestRunner.assertEquals(Arrays.asList(32, 44, 54, 65), VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, tree, 30, 70), "inRange(30, 70)");
            VplTestRunner.assertEquals(Arrays.asList(17, 28, 32), VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, tree, 17, 32), "inclusive endpoints [17, 32]");
            VplTestRunner.assertEquals(10, tree.size(), "inRange must not modify tree");
        });

        t.test("Lab11.inRange", "Handles lo > hi, empty tree, and null tree", 2, () -> {
            Class<?>[] sig = {MySearchTree.class, int.class, int.class};
            MySearchTree<Integer> tree = makeTree(8, 17, 28);
            VplTestRunner.assertEquals(Collections.emptyList(), VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, tree, 50, 10), "lo > hi returns empty list");
            VplTestRunner.assertEquals(Collections.emptyList(), VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, newAVLTree(), 0, 100), "empty tree returns empty list");
            VplTestRunner.assertEquals(Collections.emptyList(), VplTestRunner.invokeStatic(Lab11.class, "inRange", sig, null, 0, 100), "null tree returns empty list");
        });

        t.finish();
    }
}
