import { useData } from '../context/DataContext';

/** A small colored dot and the category name. Renders nothing for an unknown category. */
export function CategoryBadge({ categoryId }: { categoryId: string | null }) {
  const category = useData().category(categoryId);
  if (!category) return null;
  return (
    <span className="category-badge">
      <span className="category-badge__dot" style={{ background: category.color }} aria-hidden="true" />
      {category.name}
    </span>
  );
}
