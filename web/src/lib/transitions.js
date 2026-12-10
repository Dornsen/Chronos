// View Transitions wrapper (BrowserRouter has no built-in viewTransition).
// dir → <html data-nav>: next / prev = slide, view = zoom, page = fade (transitions.css).
// <TransitionCommit /> resolves the transition after the new route renders.

let pending = null;

function finish() {
  if (pending) {
    pending();
    pending = null;
  }
}

export function setNavDirection(dir) {
  document.documentElement.dataset.nav = dir;
}

export function withTransition(dir, update) {
  setNavDirection(dir);
  if (typeof document.startViewTransition !== 'function') {
    update();
    return;
  }
  finish();
  document.startViewTransition(() => new Promise((resolve) => {
    pending = resolve;
    update();
    setTimeout(finish, 500); // fallback if the route did not change
  }));
}

// Called from a layout effect after each location change.
export function transitionCommitted() {
  finish();
}
