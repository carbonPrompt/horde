// 0.65: in-game dialogs (confirmations and notices) in place of the browser's confirm()/alert(), which showed as
// Windows popups in the desktop app. One at a time; more wait their turn. The game pauses while one is open.

export interface AskOpts {
  title: string;
  html: string; // trusted markup built by the game (escape any player or file text before passing it)
  ok: string;
  cancel?: string; // no cancel: a notice with one button
  danger?: boolean; // the ok button is the destructive one
  defaultCancel?: boolean; // Enter means cancel (End round: Keep fighting)
}
interface Pending { o: AskOpts; resolve: (v: boolean) => void }

export class DialogQueue {
  private q: Pending[] = [];
  onChange?: (cur: AskOpts | null) => void;
  onOpen?: () => void;
  onClose?: () => void;
  get current(): AskOpts | null { return this.q[0]?.o ?? null; }
  ask(o: AskOpts): Promise<boolean> {
    return new Promise(resolve => {
      this.q.push({ o, resolve });
      if (this.q.length === 1) { this.onOpen?.(); this.onChange?.(o); }
    });
  }
  /** Close the current dialog with this answer and show the next one, if any. */
  answer(v: boolean) {
    const p = this.q.shift(); if (!p) return;
    p.resolve(v);
    if (this.q.length) this.onChange?.(this.q[0].o);
    else { this.onChange?.(null); this.onClose?.(); }
  }
  /** Keyboard: Escape cancels, Enter takes the default. True when a dialog took the key. */
  key(k: string): boolean {
    const o = this.current; if (!o) return false;
    if (k === "Escape") { this.answer(false); return true; }
    if (k === "Enter") { this.answer(!o.defaultCancel); return true; }
    return true; // a dialog is up: the game doesn't get keys
  }
}

export const dialogs = new DialogQueue();
export const ask = (o: AskOpts) => dialogs.ask(o);
export const tell = (title: string, html: string) => dialogs.ask({ title, html, ok: "OK" }).then(() => undefined);
export const dialogOpen = () => dialogs.current !== null;

/** Draw the current dialog into `root` (the #dialog overlay) and wire its buttons. */
export function mountDialog(root: HTMLElement, hooks: { open(): void; close(): void }) {
  dialogs.onOpen = hooks.open;
  dialogs.onClose = hooks.close;
  dialogs.onChange = o => {
    root.hidden = !o;
    if (!o) { root.innerHTML = ""; return; }
    root.innerHTML = `<div class="dlg-card${o.danger ? " danger" : ""}" role="dialog" aria-modal="true"><h2>${o.title}</h2><div class="dlg-body">${o.html}</div>`
      + `<div class="dlg-btns">${o.cancel ? `<button data-dlg="0"${o.defaultCancel ? ' class="dflt"' : ""}>${o.cancel}</button>` : ""}<button data-dlg="1" class="${o.danger ? "danger" : ""}${o.defaultCancel ? "" : " dflt"}">${o.ok}</button></div></div>`;
    root.querySelector<HTMLButtonElement>(".dflt")?.focus();
  };
  root.addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-dlg]"); if (b) dialogs.answer(b.dataset.dlg === "1"); });
}
