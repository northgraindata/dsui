import adapters from "../assets/navigation/adapters.webp";
import home from "../assets/navigation/home.webp";
import settings from "../assets/navigation/settings.webp";

const marks = { home, adapters, settings };

export function NavigationMark({ name }: { name: keyof typeof marks }) {
  return (
    <img
      className="navigation-mark"
      src={marks[name]}
      width="26"
      height="26"
      alt=""
    />
  );
}
