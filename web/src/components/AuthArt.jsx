import { Link } from 'react-router-dom';

import Enso from './Enso';
import Grain from './Grain';

export default function AuthArt() {
  return (
    <>
      <Grain />
      <Link to="/" className="auth__logo">
        <Enso size={18} className="auth__logo-enso" />
        chronos/
      </Link>
      <div className="auth__now" aria-hidden="true">
        n
        <Enso className="auth__now-o" />
        w
      </div>
    </>
  );
}
