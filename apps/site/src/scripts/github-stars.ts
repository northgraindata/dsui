const SPIN = "cubic-bezier(0.16, 1, 0.3, 1)";

/** One reel for a digit: it passes through some full turns, then settles. */
function reel(digit: number, turns: number): HTMLElement {
  const column = document.createElement("span");
  column.className = "star-reel";
  const strip = document.createElement("span");
  for (let step = 0; step <= turns * 10 + digit; step += 1) {
    const cell = document.createElement("span");
    cell.textContent = String(step % 10);
    strip.append(cell);
  }
  column.append(strip);
  return column;
}

/** A reel that starts spinning on the next frame and stops on its digit. */
function spinningReel(digit: number, place: number): HTMLElement {
  // Later digits turn further and stop later, like a mechanical counter.
  const column = reel(digit, 2 + place);
  const strip = column.lastElementChild;
  if (!(strip instanceof HTMLElement)) return column;
  const end = `translateY(-${strip.childElementCount - 1}em)`;
  strip.style.transform = end;
  requestAnimationFrame(() => {
    strip.animate([{ transform: "translateY(0)" }, { transform: end }], {
      duration: 1800 + place * 300,
      easing: SPIN,
    });
  });
  return column;
}

/** Rolls the count in, fast at first and slowing into place. */
function roll(label: HTMLElement, value: string): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    label.textContent = value;
    return;
  }
  const visual = document.createElement("span");
  visual.className = "star-digits";
  visual.setAttribute("aria-hidden", "true");
  const spoken = document.createElement("span");
  spoken.className = "sr-only";
  spoken.textContent = value;

  let place = 0;
  for (const character of value) {
    if (!/\d/.test(character)) {
      visual.append(character);
      continue;
    }
    visual.append(spinningReel(Number(character), place));
    place += 1;
  }
  label.replaceChildren(visual, spoken);
}

const labels = document.querySelectorAll<HTMLElement>("[data-github-stars]");

fetch("https://api.github.com/repos/northgraindata/dsui", {
  headers: { Accept: "application/vnd.github+json" },
})
  .then(async (response) => {
    if (!response.ok) {
      throw new Error(`GitHub repository request failed: ${response.status}`);
    }

    const repository: unknown = await response.json();
    if (
      !repository ||
      typeof repository !== "object" ||
      !("stargazers_count" in repository) ||
      typeof repository.stargazers_count !== "number"
    ) {
      throw new Error(
        "GitHub repository response did not include a star count",
      );
    }

    return new Intl.NumberFormat("en", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(repository.stargazers_count);
  })
  .then((stars) => {
    for (const label of labels) roll(label, stars);
  })
  .catch((error: unknown) => {
    console.warn("Unable to load GitHub star count", error);
  });
