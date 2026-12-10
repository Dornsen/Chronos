import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { withTransition } from '../lib/transitions';

// Wraps internal link clicks in a "page" view transition.
// Capture phase, so react-router's <Link> sees defaultPrevented and skips.
export default function PageTransitions() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    function onClick(e) {
      const modified = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      if (e.defaultPrevented || e.button !== 0 || modified) return;
      const a = e.target.closest?.('a[href]');
      // tabs run their own transition
      if (!a || a.hasAttribute('data-own-transition') || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const to = url.pathname + url.search + url.hash;
      if (to === location.pathname + location.search + location.hash) return;
      e.preventDefault();
      withTransition('page', () => navigate(to));
    }
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [navigate, location]);

  return null;
}
