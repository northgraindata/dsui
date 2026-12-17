/** SSH has no official mark, so this is DSUI's own: a terminal prompt. */
const sshLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1f2933"/><path d="M15 21l12 11-12 11" fill="none" stroke="#5eead4" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M33 44h16" stroke="#f8fafc" stroke-width="6" stroke-linecap="round"/></svg>`;

export const sshIconUrl = `data:image/svg+xml,${encodeURIComponent(sshLogo)}`;
