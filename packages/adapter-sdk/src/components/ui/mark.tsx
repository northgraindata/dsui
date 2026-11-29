import { WorkbenchIcon } from "./icons";

/** A system's own logo, or one generic icon where it has none. */
export function Mark({
  image,
  fallback,
}: {
  image?: string;
  fallback: string;
}) {
  return (
    <span className="dsui-mark" aria-hidden="true" data-image={Boolean(image)}>
      {image ? (
        <img src={image} alt="" />
      ) : (
        <WorkbenchIcon name={fallback} size={15} />
      )}
    </span>
  );
}
