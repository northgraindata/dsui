/*
 * Stands in for Shaper's embed script in the gallery, which has no Shaper.
 * It asks for a token the way the real one does and says what it was given.
 */
window.shaper = {
  dashboard({ container, dashboardId, getJwt }) {
    const note = document.createElement("p");
    note.style.cssText =
      "margin:0;padding:48px 16px;text-align:center;font:13px system-ui;color:#8399bd";
    note.textContent = "Asking for access…";
    container.append(note);
    getJwt().then(
      () => {
        note.textContent = `Shaper draws the dashboard ${dashboardId} here.`;
      },
      (error) => {
        note.textContent = error.message;
      },
    );
    // The stub never changes once drawn.
    const nothing = () => undefined;
    return { update: nothing, destroy: nothing };
  },
};
