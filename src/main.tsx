import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {WeaponShowcaseView} from './components/WeaponShowcaseView.tsx';
import './index.css';

const isWeaponShowcase =
  typeof window !== 'undefined' && window.location.search.includes('weaponShowcase=');

const loader = document.getElementById('initial-loader');
if (loader) {
  loader.style.opacity = '0';
  setTimeout(() => loader.remove(), 300);
}

createRoot(document.getElementById('root')!).render(
  isWeaponShowcase ? <WeaponShowcaseView /> : <App />,
);
