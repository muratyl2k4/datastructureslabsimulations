import java.util.List;

public class Lab11 {
}

// ===================================================================
// Provided interfaces. Do not modify.
// ===================================================================

interface MyList<E> {
    int size();
    boolean isEmpty();
}

interface MySearchTree<E extends Comparable<E>> extends MyList<E> {
    boolean insert(E e);
    boolean remove(E e);
    boolean contains(E e);
    E min();
    E max();
    int height();
    List<E> inorder();
    List<E> preorder();
    List<E> postorder();
}
